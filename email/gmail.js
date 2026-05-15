const { google } = require('googleapis');
const db = require('../db');
const { parseEmailForProject } = require('./parser');

function saveToken(tokens) {
  db.prepare(`
    INSERT INTO oauth_tokens (provider, token_json, updated_at)
    VALUES ('gmail', ?, datetime('now'))
    ON CONFLICT(provider) DO UPDATE SET token_json = excluded.token_json, updated_at = excluded.updated_at
  `).run(JSON.stringify(tokens));
}

function loadToken() {
  const row = db.prepare("SELECT token_json FROM oauth_tokens WHERE provider = 'gmail'").get();
  return row ? JSON.parse(row.token_json) : null;
}

function getOAuthClient() {
  const client = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    process.env.GMAIL_REDIRECT_URI || 'http://localhost:3000/api/auth/gmail/callback'
  );

  const token = loadToken();
  if (token) {
    client.setCredentials(token);
    client.on('tokens', (tokens) => {
      const current = loadToken() || {};
      if (tokens.refresh_token) current.refresh_token = tokens.refresh_token;
      current.access_token = tokens.access_token;
      current.expiry_date = tokens.expiry_date;
      saveToken(current);
    });
  } else if (process.env.GMAIL_REFRESH_TOKEN) {
    client.setCredentials({ refresh_token: process.env.GMAIL_REFRESH_TOKEN });
  }
  return client;
}

function getAuthUrl() {
  const client = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    process.env.GMAIL_REDIRECT_URI || 'http://localhost:3000/api/auth/gmail/callback'
  );
  return client.generateAuthUrl({
    access_type: 'offline',
    scope: ['https://www.googleapis.com/auth/gmail.readonly'],
    prompt: 'consent',
  });
}

async function handleCallback(code) {
  const client = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    process.env.GMAIL_REDIRECT_URI || 'http://localhost:3000/api/auth/gmail/callback'
  );
  const { tokens } = await client.getToken(code);
  saveToken(tokens);
  console.log('[gmail] OAuth tokens saved to database.');
}

async function pollGmail() {
  if (!process.env.GMAIL_CLIENT_ID) return;
  const auth = getOAuthClient();
  const gmail = google.gmail({ version: 'v1', auth });

  const settings = require('../settings.json');
  const senderEmails = Object.values(settings.team_emails).flat();
  const fromQuery = senderEmails.map(e => `from:${e}`).join(' OR ');

  const since = new Date(Date.now() - 16 * 60 * 1000);
  const afterEpoch = Math.floor(since.getTime() / 1000);
  const query = `(${fromQuery}) after:${afterEpoch}`;

  let messages;
  try {
    const res = await gmail.users.messages.list({ userId: 'me', q: query, maxResults: 20 });
    messages = res.data.messages || [];
  } catch (err) {
    console.error('[gmail] list error:', err.message);
    return;
  }

  for (const msg of messages) {
    const existing = db.prepare('SELECT id FROM email_inbox WHERE message_id = ?').get(msg.id);
    if (existing) continue;

    try {
      const detail = await gmail.users.messages.get({ userId: 'me', id: msg.id, format: 'full' });
      const headers = detail.data.payload.headers;
      const subject = headers.find(h => h.name === 'Subject')?.value || '(no subject)';
      const fromHeader = headers.find(h => h.name === 'From')?.value || '';
      const senderEmail = fromHeader.match(/<(.+)>/)?.[1] || fromHeader;
      const senderName = fromHeader.replace(/<.+>/, '').trim().replace(/"/g, '') || senderEmail;

      let bodyText = '';
      const extractBody = (parts) => {
        if (!parts) return;
        for (const part of parts) {
          if (part.mimeType === 'text/plain' && part.body?.data) {
            bodyText += Buffer.from(part.body.data, 'base64').toString('utf8');
          } else if (part.parts) {
            extractBody(part.parts);
          }
        }
      };
      if (detail.data.payload.body?.data) {
        bodyText = Buffer.from(detail.data.payload.body.data, 'base64').toString('utf8');
      } else {
        extractBody(detail.data.payload.parts);
      }

      const preview = bodyText.substring(0, 500);
      const parsed = parseEmailForProject(subject, bodyText);

      db.prepare(`
        INSERT OR IGNORE INTO email_inbox
          (message_id, source, sender_name, sender_email, subject, body_preview,
           matched_project_id, matched_project_name, extracted_note, confidence, review_status)
        VALUES (?, 'gmail', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        msg.id, senderName, senderEmail, subject, preview,
        parsed.project_id, parsed.project_name, parsed.note,
        parsed.confidence,
        parsed.confidence === 'high' ? 'auto_confirmed' : 'pending'
      );

      if (parsed.confidence === 'high' && parsed.project_id) {
        db.prepare(`
          INSERT INTO updates (project_id, project_name, note, source, email_subject, owner)
          VALUES (?, ?, ?, '📧 Gmail', ?, ?)
        `).run(parsed.project_id, parsed.project_name, parsed.note, subject, senderName);
        db.prepare("UPDATE email_inbox SET review_status = 'confirmed' WHERE message_id = ?").run(msg.id);
      }
    } catch (err) {
      console.error('[gmail] message fetch error:', err.message);
    }
  }
}

module.exports = { pollGmail, getAuthUrl, handleCallback };
