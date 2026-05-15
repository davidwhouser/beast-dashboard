const db = require('../db');
const { parseEmailForProject } = require('./parser');

function saveToken(tokens) {
  db.prepare(`
    INSERT INTO oauth_tokens (provider, token_json, updated_at)
    VALUES ('outlook', ?, datetime('now'))
    ON CONFLICT(provider) DO UPDATE SET token_json = excluded.token_json, updated_at = excluded.updated_at
  `).run(JSON.stringify(tokens));
}

function loadToken() {
  const row = db.prepare("SELECT token_json FROM oauth_tokens WHERE provider = 'outlook'").get();
  return row ? JSON.parse(row.token_json) : null;
}

function getAuthUrl() {
  const params = new URLSearchParams({
    client_id: process.env.OUTLOOK_CLIENT_ID || '',
    response_type: 'code',
    redirect_uri: process.env.OUTLOOK_REDIRECT_URI || 'http://localhost:3000/api/auth/outlook/callback',
    response_mode: 'query',
    scope: 'https://graph.microsoft.com/Mail.Read offline_access',
  });
  const tenant = process.env.OUTLOOK_TENANT_ID || 'common';
  return `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize?${params}`;
}

async function fetchToken(params) {
  const tenant = process.env.OUTLOOK_TENANT_ID || 'common';
  const res = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.OUTLOOK_CLIENT_ID || '',
      client_secret: process.env.OUTLOOK_CLIENT_SECRET || '',
      redirect_uri: process.env.OUTLOOK_REDIRECT_URI || 'http://localhost:3000/api/auth/outlook/callback',
      ...params,
    }),
  });
  if (!res.ok) throw new Error(`Token fetch failed: ${res.status}`);
  return res.json();
}

async function handleCallback(code) {
  const tokens = await fetchToken({ grant_type: 'authorization_code', code });
  tokens.expires_at = Date.now() + tokens.expires_in * 1000;
  saveToken(tokens);
  console.log('[outlook] OAuth tokens saved to database.');
}

async function getAccessToken() {
  let tokens = loadToken();

  if (!tokens && process.env.OUTLOOK_REFRESH_TOKEN) {
    tokens = { refresh_token: process.env.OUTLOOK_REFRESH_TOKEN, expires_at: 0 };
  }

  if (!tokens) throw new Error('No Outlook tokens available — reconnect via dashboard');

  if (tokens.expires_at && Date.now() < tokens.expires_at - 60000) {
    return tokens.access_token;
  }

  const refreshed = await fetchToken({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token });
  refreshed.expires_at = Date.now() + refreshed.expires_in * 1000;
  if (!refreshed.refresh_token) refreshed.refresh_token = tokens.refresh_token;
  saveToken(refreshed);
  return refreshed.access_token;
}

async function pollOutlook() {
  if (!process.env.OUTLOOK_CLIENT_ID) return;

  let accessToken;
  try {
    accessToken = await getAccessToken();
  } catch (err) {
    console.error('[outlook] token error:', err.message);
    return;
  }

  const since = new Date(Date.now() - 16 * 60 * 1000).toISOString();
  const filter = encodeURIComponent(`receivedDateTime ge ${since}`);
  const url = `https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?$filter=${filter}&$top=20&$select=id,subject,from,bodyPreview,body,internetMessageId`;

  let messages;
  try {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) throw new Error(`Graph API: ${res.status}`);
    const data = await res.json();
    messages = data.value || [];
  } catch (err) {
    console.error('[outlook] fetch error:', err.message);
    return;
  }

  const settings = require('../settings.json');
  const senderEmails = Object.values(settings.team_emails).flat().map(e => e.toLowerCase());

  for (const msg of messages) {
    const senderEmail = msg.from?.emailAddress?.address?.toLowerCase() || '';
    if (!senderEmails.some(e => senderEmail.includes(e.split('@')[1] || e))) {
      const domains = settings.watch_domains || [];
      if (!domains.some(d => senderEmail.endsWith(d))) continue;
    }

    const msgId = msg.internetMessageId || msg.id;
    const existing = db.prepare('SELECT id FROM email_inbox WHERE message_id = ?').get(msgId);
    if (existing) continue;

    const subject = msg.subject || '(no subject)';
    const senderName = msg.from?.emailAddress?.name || senderEmail;
    const bodyText = msg.body?.content?.replace(/<[^>]*>/g, ' ') || msg.bodyPreview || '';
    const preview = bodyText.substring(0, 500);
    const parsed = parseEmailForProject(subject, bodyText);

    db.prepare(`
      INSERT OR IGNORE INTO email_inbox
        (message_id, source, sender_name, sender_email, subject, body_preview,
         matched_project_id, matched_project_name, extracted_note, confidence, review_status)
      VALUES (?, 'outlook', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      msgId, senderName, senderEmail, subject, preview,
      parsed.project_id, parsed.project_name, parsed.note,
      parsed.confidence,
      parsed.confidence === 'high' ? 'auto_confirmed' : 'pending'
    );

    if (parsed.confidence === 'high' && parsed.project_id) {
      db.prepare(`
        INSERT INTO updates (project_id, project_name, note, source, email_subject, owner)
        VALUES (?, ?, ?, '📧 Outlook', ?, ?)
      `).run(parsed.project_id, parsed.project_name, parsed.note, subject, senderName);
      db.prepare("UPDATE email_inbox SET review_status = 'confirmed' WHERE message_id = ?").run(msgId);
    }
  }
}

module.exports = { pollOutlook, getAuthUrl, handleCallback };
