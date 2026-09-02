require('dotenv').config();
const express = require('express');
const path = require('path');
const cron = require('node-cron');
const nodemailer = require('nodemailer');
const db = require('./db');
const Anthropic = process.env.ANTHROPIC_API_KEY
  ? new (require('@anthropic-ai/sdk'))()
  : null;

const Groq = process.env.GROQ_API_KEY
  ? new (require('groq-sdk'))({ apiKey: process.env.GROQ_API_KEY })
  : null;

// Email transporter — configured via Railway env vars
const mailer = (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: false,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
  : null;

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

// ─── WHISPER TRANSCRIPTION ────────────────────────────────────────────────────
app.post('/api/transcribe', upload.single('audio'), async (req, res) => {
  if (!Groq) return res.status(503).json({ error: 'GROQ_API_KEY not set' });
  if (!req.file) return res.status(400).json({ error: 'No audio file' });
  try {
    const { toFile } = require('groq-sdk');
    const file = await toFile(req.file.buffer, 'audio.webm', { type: req.file.mimetype });
    const result = await Groq.audio.transcriptions.create({
      file,
      model: 'whisper-large-v3-turbo',
      language: 'en',
    });
    res.json({ text: result.text });
  } catch(e) {
    console.error('Transcription error:', e);
    res.status(500).json({ error: e.message });
  }
});

// ─── PROJECTS ────────────────────────────────────────────────────────────────

app.get('/api/projects', (req, res) => {
  const projects = db.prepare("SELECT * FROM projects ORDER BY CASE status WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 WHEN 'blocked' THEN 3 WHEN 'upcoming' THEN 4 WHEN 'ready' THEN 5 WHEN 'done' THEN 6 WHEN 'on-deck' THEN 7 ELSE 8 END, goal_date ASC NULLS LAST, name ASC").all();
  res.json(projects);
});

app.post('/api/projects', (req, res) => {
  const { name, status, goal_date, packaging_date, owner, tasks, notes } = req.body;
  if (!name) return res.status(400).json({ error: 'Project name is required' });
  const result = db.prepare(`
    INSERT INTO projects (name, status, goal_date, packaging_date, owner, tasks, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(name, status || 'upcoming', goal_date || null, packaging_date || null, owner || 'Unassigned', tasks || '0/7', notes || '');
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(result.lastInsertRowid);
  res.json(project);
});

app.put('/api/projects/:id', (req, res) => {
  const { id } = req.params;
  const { name, status, goal_date, packaging_date, owner, tasks, notes, completed_date, packaging_checklist } = req.body;
  const existing = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Project not found' });

  const resolvedCompletedDate = status === 'done' && !existing.completed_date
    ? (completed_date || new Date().toISOString().split('T')[0])
    : (status !== 'done' ? null : existing.completed_date);

  db.prepare(`
    UPDATE projects SET
      name = ?, status = ?, goal_date = ?, packaging_date = ?,
      owner = ?, tasks = ?, notes = ?, completed_date = ?,
      packaging_checklist = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    name ?? existing.name,
    status ?? existing.status,
    goal_date !== undefined ? goal_date : existing.goal_date,
    packaging_date !== undefined ? packaging_date : existing.packaging_date,
    owner ?? existing.owner,
    (tasks !== undefined && tasks !== null) ? tasks : existing.tasks,
    notes !== undefined ? notes : existing.notes,
    resolvedCompletedDate,
    packaging_checklist !== undefined ? packaging_checklist : (existing.packaging_checklist || '{}'),
    id
  );
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  res.json(project);
});

// Packaging checklist — toggle individual steps per project
app.put('/api/projects/:id/pkg-checklist', (req, res) => {
  const { step, checked } = req.body;
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);
  if (!project) return res.status(404).json({ error: 'Not found' });
  let cl = {};
  try { cl = JSON.parse(project.packaging_checklist || '{}'); } catch(e) {}
  cl[step] = !!checked;
  db.prepare('UPDATE projects SET packaging_checklist = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(JSON.stringify(cl), req.params.id);
  res.json({ success: true, packaging_checklist: cl });
});

app.delete('/api/projects/:id', (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT id FROM projects WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Project not found' });
  db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  res.json({ success: true });
});

// ─── STATS ────────────────────────────────────────────────────────────────────

app.get('/api/stats', (req, res) => {
  const stats = db.prepare(`
    SELECT
      SUM(CASE WHEN status = 'critical' THEN 1 ELSE 0 END) as critical,
      SUM(CASE WHEN status = 'urgent' THEN 1 ELSE 0 END) as urgent,
      SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END) as blocked,
      SUM(CASE WHEN status = 'upcoming' THEN 1 ELSE 0 END) as upcoming,
      SUM(CASE WHEN status = 'ready' THEN 1 ELSE 0 END) as ready,
      SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) as done,
      COUNT(*) as total
    FROM projects
  `).get();

  const emailCount = db.prepare("SELECT COUNT(*) as c FROM email_inbox WHERE review_status = 'pending'").get();
  res.json({ ...stats, pending_emails: emailCount.c });
});

// ─── UPDATES ─────────────────────────────────────────────────────────────────

app.get('/api/updates', (req, res) => {
  const limit = parseInt(req.query.limit) || 50;
  const project_id = req.query.project_id;
  const emailSources = ['📧 Gmail', '📧 Outlook', 'gmail', 'outlook'];
  const excludeClause = `source NOT IN (${emailSources.map(() => '?').join(',')})`;
  if (project_id) {
    const updates = db.prepare(`SELECT * FROM updates WHERE project_id = ? AND ${excludeClause} ORDER BY created_at DESC LIMIT ?`).all(project_id, ...emailSources, limit);
    return res.json(updates);
  }
  const updates = db.prepare(`SELECT * FROM updates WHERE ${excludeClause} ORDER BY created_at DESC LIMIT ?`).all(...emailSources, limit);
  res.json(updates);
});

// ─── PROJECT TASKS ────────────────────────────────────────────────────────────

function syncTaskProgress(projectId) {
  const all = db.prepare('SELECT COUNT(*) as c FROM project_tasks WHERE project_id = ?').get(projectId).c;
  const done = db.prepare('SELECT COUNT(*) as c FROM project_tasks WHERE project_id = ? AND done = 1').get(projectId).c;
  db.prepare('UPDATE projects SET tasks = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(all > 0 ? `${done}/${all}` : '0/0', projectId);
}

app.get('/api/projects/:id/tasks', (req, res) => {
  const tasks = db.prepare('SELECT * FROM project_tasks WHERE project_id = ? ORDER BY sort_order ASC, created_at ASC').all(req.params.id);
  res.json(tasks);
});

app.post('/api/projects/:id/tasks', (req, res) => {
  const { title, assigned_to, note } = req.body;
  if (!title?.trim()) return res.status(400).json({ error: 'Title required' });
  const count = db.prepare('SELECT COUNT(*) as c FROM project_tasks WHERE project_id = ?').get(req.params.id).c;
  const result = db.prepare('INSERT INTO project_tasks (project_id, title, assigned_to, note, sort_order) VALUES (?, ?, ?, ?, ?)').run(req.params.id, title.trim(), assigned_to || null, note || '', count);
  syncTaskProgress(req.params.id);
  res.json(db.prepare('SELECT * FROM project_tasks WHERE id = ?').get(result.lastInsertRowid));
});

app.put('/api/tasks/:id', (req, res) => {
  const task = db.prepare('SELECT * FROM project_tasks WHERE id = ?').get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Not found' });
  const { title, done, assigned_to, note } = req.body;
  db.prepare('UPDATE project_tasks SET title = ?, done = ?, assigned_to = ?, note = ? WHERE id = ?').run(
    title ?? task.title,
    done !== undefined ? (done ? 1 : 0) : task.done,
    assigned_to !== undefined ? assigned_to : task.assigned_to,
    note !== undefined ? note : task.note,
    req.params.id
  );
  syncTaskProgress(task.project_id);
  res.json(db.prepare('SELECT * FROM project_tasks WHERE id = ?').get(req.params.id));
});

app.delete('/api/tasks/:id', (req, res) => {
  const task = db.prepare('SELECT * FROM project_tasks WHERE id = ?').get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Not found' });
  db.prepare('DELETE FROM project_tasks WHERE id = ?').run(req.params.id);
  syncTaskProgress(task.project_id);
  res.json({ success: true });
});

app.post('/api/updates', (req, res) => {
  const { project_id, project_name, status, owner, tasks, note, source, email_subject } = req.body;
  if (!project_name && !project_id) return res.status(400).json({ error: 'project_name or project_id required' });

  let resolvedName = project_name;
  if (project_id && !project_name) {
    const p = db.prepare('SELECT name FROM projects WHERE id = ?').get(project_id);
    if (p) resolvedName = p.name;
  }

  const result = db.prepare(`
    INSERT INTO updates (project_id, project_name, status, owner, tasks, note, source, email_subject)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(project_id || null, resolvedName, status || null, owner || null, tasks || null, note || '', source || 'manual', email_subject || null);

  if (project_id) {
    const fields = [];
    const vals = [];
    if (status) { fields.push('status = ?'); vals.push(status); }
    if (owner) { fields.push('owner = ?'); vals.push(owner); }
    if (tasks) { fields.push('tasks = ?'); vals.push(tasks); }
    if (fields.length) {
      fields.push('updated_at = CURRENT_TIMESTAMP');
      vals.push(project_id);
      db.prepare(`UPDATE projects SET ${fields.join(', ')} WHERE id = ?`).run(...vals);
    }
  }

  const update = db.prepare('SELECT * FROM updates WHERE id = ?').get(result.lastInsertRowid);
  res.json(update);
});

app.put('/api/updates/:id', (req, res) => {
  const { note } = req.body;
  const existing = db.prepare('SELECT * FROM updates WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  db.prepare('UPDATE updates SET note = ? WHERE id = ?').run(note ?? existing.note, req.params.id);
  res.json(db.prepare('SELECT * FROM updates WHERE id = ?').get(req.params.id));
});

app.delete('/api/updates/:id', (req, res) => {
  db.prepare('DELETE FROM updates WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ─── EMAIL INBOX ──────────────────────────────────────────────────────────────

app.get('/api/emails', (req, res) => {
  const emails = db.prepare("SELECT * FROM email_inbox ORDER BY created_at DESC LIMIT 100").all();
  res.json(emails);
});

app.post('/api/emails/:id/confirm', (req, res) => {
  const email = db.prepare('SELECT * FROM email_inbox WHERE id = ?').get(req.params.id);
  if (!email) return res.status(404).json({ error: 'Not found' });

  db.prepare("UPDATE email_inbox SET review_status = 'confirmed' WHERE id = ?").run(req.params.id);

  if (email.matched_project_id) {
    db.prepare(`
      INSERT INTO updates (project_id, project_name, note, source, email_subject, owner)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(email.matched_project_id, email.matched_project_name, email.extracted_note,
      email.source === 'gmail' ? '📧 Gmail' : '📧 Outlook',
      email.subject, email.sender_name);
  }

  res.json({ success: true });
});

app.post('/api/emails/:id/dismiss', (req, res) => {
  db.prepare("UPDATE email_inbox SET review_status = 'dismissed' WHERE id = ?").run(req.params.id);
  res.json({ success: true });
});

app.post('/api/emails/poll', async (req, res) => {
  try {
    const { pollGmail } = require('./email/gmail');
    const { pollOutlook } = require('./email/outlook');
    await Promise.allSettled([pollGmail(), pollOutlook()]);
    res.json({ success: true, message: 'Poll triggered' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── OAUTH FLOWS ──────────────────────────────────────────────────────────────

app.get('/api/auth/gmail', (req, res) => {
  try {
    const { getAuthUrl } = require('./email/gmail');
    res.redirect(getAuthUrl());
  } catch (err) {
    res.status(500).send(`Gmail OAuth error: ${err.message}`);
  }
});

app.get('/api/auth/gmail/callback', async (req, res) => {
  try {
    const { handleCallback } = require('./email/gmail');
    await handleCallback(req.query.code);
    res.send('<h2 style="font-family:sans-serif">✅ Gmail connected! Close this tab and refresh the dashboard.</h2>');
  } catch (err) {
    res.status(500).send(`Gmail callback error: ${err.message}`);
  }
});

app.get('/api/auth/outlook', (req, res) => {
  try {
    const { getAuthUrl } = require('./email/outlook');
    res.redirect(getAuthUrl());
  } catch (err) {
    res.status(500).send(`Outlook OAuth error: ${err.message}`);
  }
});

app.get('/api/auth/outlook/callback', async (req, res) => {
  try {
    const { handleCallback } = require('./email/outlook');
    await handleCallback(req.query.code);
    res.send('<h2 style="font-family:sans-serif">✅ Outlook connected! Close this tab and refresh the dashboard.</h2>');
  } catch (err) {
    res.status(500).send(`Outlook callback error: ${err.message}`);
  }
});

// ─── ACTION ITEMS ────────────────────────────────────────────────────────────

app.get('/api/action-items', (req, res) => {
  const { project_id } = req.query;
  const items = project_id
    ? db.prepare(`SELECT * FROM action_items WHERE project_id = ? ORDER BY done ASC, priority = 'high' DESC, created_at DESC`).all(project_id)
    : db.prepare(`SELECT * FROM action_items ORDER BY done ASC, priority = 'high' DESC, created_at DESC`).all();
  res.json(items);
});

app.post('/api/action-items', (req, res) => {
  const { text, priority, project_id, project_name, due_date, assigned_to } = req.body;
  if (!text?.trim()) return res.status(400).json({ error: 'Text required' });
  const result = db.prepare(`INSERT INTO action_items (text, priority, project_id, project_name, due_date, assigned_to) VALUES (?, ?, ?, ?, ?, ?)`).run(
    text.trim(), priority || 'normal', project_id || null, project_name || null, due_date || null, assigned_to || null
  );
  res.json(db.prepare('SELECT * FROM action_items WHERE id = ?').get(result.lastInsertRowid));
});

app.put('/api/action-items/:id', (req, res) => {
  const { text, done, priority, due_date, assigned_to } = req.body;
  const ex = db.prepare('SELECT * FROM action_items WHERE id = ?').get(req.params.id);
  if (!ex) return res.status(404).json({ error: 'Not found' });
  const completedAt = done && !ex.done ? new Date().toISOString() : (done ? ex.completed_at : null);
  db.prepare(`UPDATE action_items SET text=?, done=?, priority=?, due_date=?, completed_at=?, assigned_to=? WHERE id=?`).run(
    text ?? ex.text,
    done !== undefined ? (done ? 1 : 0) : ex.done,
    priority ?? ex.priority,
    due_date !== undefined ? due_date : ex.due_date,
    completedAt,
    assigned_to !== undefined ? assigned_to : ex.assigned_to,
    req.params.id
  );
  res.json(db.prepare('SELECT * FROM action_items WHERE id = ?').get(req.params.id));
});

app.delete('/api/action-items/:id', (req, res) => {
  db.prepare('DELETE FROM action_items WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

app.post('/api/send-notification', async (req, res) => {
  if (!mailer) {
    return res.status(503).json({ error: 'Email not configured. Add SMTP_HOST, SMTP_USER, SMTP_PASS to Railway variables.' });
  }
  const { to_email, to_name, subject, message } = req.body;
  if (!to_email || !subject) return res.status(400).json({ error: 'Missing required fields' });

  try {
    await mailer.sendMail({
      from: `"Beast Command Center" <${process.env.SMTP_USER}>`,
      to: `${to_name} <${to_email}>`,
      subject,
      text: message,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto">
          <div style="background:#1a1a1a;padding:20px 24px;border-top:3px solid #c19a6b">
            <div style="color:#c19a6b;font-size:11px;letter-spacing:3px;text-transform:uppercase;margin-bottom:6px">Beast Command Center</div>
            <div style="color:#ffffff;font-size:20px;font-weight:700">${subject}</div>
          </div>
          <div style="background:#f9f9f9;padding:24px;border:1px solid #e5e5e5;border-top:none">
            <p style="color:#333;font-size:14px;line-height:1.6;white-space:pre-wrap">${message}</p>
          </div>
          <div style="padding:12px 24px;background:#f0f0f0;border:1px solid #e5e5e5;border-top:none">
            <span style="color:#999;font-size:11px">Sent from Beast Broadheads Command Center</span>
          </div>
        </div>`,
    });
    res.json({ success: true });
  } catch(e) {
    console.error('Email send error:', e);
    res.status(500).json({ error: e.message });
  }
});

// ─── AI DEBRIEF ──────────────────────────────────────────────────────────────

app.post('/api/debrief', async (req, res) => {
  if (!Anthropic) {
    return res.status(503).json({ error: 'ANTHROPIC_API_KEY not set. Add it to your Railway environment variables.' });
  }

  const { text } = req.body;
  if (!text?.trim()) return res.status(400).json({ error: 'No text provided' });

  // Build project context for Claude
  const projects = db.prepare(`SELECT id, name, status, owner FROM projects WHERE status != 'done' ORDER BY name`).all();
  const projectList = projects.map(p => `  - ID ${p.id}: "${p.name}" (${p.status}, owner: ${p.owner})`).join('\n');

  const prompt = `You are a project management assistant for Beast Broadheads / Bowmar Archery, a high-performance archery product company.

Active projects:
${projectList}

The user has dictated or typed this daily update (may be unstructured, voice-transcribed, or shorthand):
"${text}"

Your job:
1. Parse this into structured project log entries — match mentions to the closest project by name, nickname, or context
2. Extract any action items (things that need to happen, assigned or not)
3. Note anything you couldn't match to a project

Return ONLY valid JSON, no explanation, no markdown:
{
  "entries": [
    {
      "project_id": <number>,
      "project_name": "<exact project name>",
      "log_entry": "<clean, professional 1-3 sentence progress note>",
      "confidence": "high" | "medium" | "low"
    }
  ],
  "action_items": [
    {
      "text": "<action item text>",
      "project_id": <number or null>,
      "project_name": "<project name or null>"
    }
  ],
  "unmatched": ["<any text that couldn't be matched to a project>"]
}

Rules:
- Write log entries in past tense, professional tone
- Match aggressively — if the user says "quiver", "vault", "knife", "sharpener", "nock", "sight", "fixed blade", "practice tip", "150", "rollx", match to the closest project. Nicknames and partials are expected.
- Only include entries with actual meaningful content (skip filler like "worked on stuff")
- Extract action items even if they're mid-sentence
- If you're unsure of a match, use confidence "low" — never skip a mention just because the name isn't exact`;

  try {
    const message = await Anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    });

    const raw = message.content[0].text.trim();
    // Strip any accidental markdown fences
    const clean = raw.replace(/^```json\n?/, '').replace(/\n?```$/, '').trim();
    const parsed = JSON.parse(clean);
    res.json(parsed);
  } catch (e) {
    console.error('Debrief error:', e);
    res.status(500).json({ error: 'Failed to parse debrief: ' + e.message });
  }
});

// ─── MORNING BRIEF ───────────────────────────────────────────────────────────

app.post('/api/morning-brief', async (req, res) => {
  if (!Anthropic) return res.status(503).json({ error: 'ANTHROPIC_API_KEY not set' });

  const today = new Date().toISOString().split('T')[0];
  const projects = db.prepare(`SELECT * FROM projects WHERE status != 'done' ORDER BY status`).all();
  const updates  = db.prepare(`SELECT project_id, MAX(created_at) as last_update FROM updates GROUP BY project_id`).all();
  const actions  = db.prepare(`SELECT COUNT(*) as c FROM action_items WHERE done = 0`).get();
  const highActions = db.prepare(`SELECT COUNT(*) as c FROM action_items WHERE done = 0 AND priority = 'high'`).get();

  const lastUpdateMap = {};
  for (const u of updates) lastUpdateMap[u.project_id] = u.last_update;

  const projectLines = projects.map(p => {
    const lastUp  = lastUpdateMap[p.id];
    const daysSince = lastUp ? Math.floor((new Date() - new Date(lastUp)) / 86400000) : 999;
    const daysToGoal = p.goal_date ? Math.ceil((new Date(p.goal_date + 'T00:00:00') - new Date()) / 86400000) : null;
    const daysToPkg  = p.packaging_date ? Math.ceil((new Date(p.packaging_date + 'T00:00:00') - new Date()) / 86400000) : null;
    return `- ${p.name} [${p.status}] last-update:${daysSince}d-ago${daysToGoal !== null ? ` goal:${daysToGoal}d` : ''}${daysToPkg !== null ? ` packaging:${daysToPkg}d` : ''}`;
  }).join('\n');

  const actionItems = db.prepare(`SELECT text, project_name, priority FROM action_items WHERE done = 0 ORDER BY priority = 'high' DESC, created_at ASC LIMIT 10`).all();
  const staleActions = db.prepare(`SELECT text FROM action_items WHERE done = 0 AND created_at < datetime('now', '-30 days') ORDER BY created_at ASC LIMIT 5`).all();
  const recentUpdates = db.prepare(`SELECT u.note, p.name as proj FROM updates u JOIN projects p ON u.project_id = p.id WHERE u.source != 'email' ORDER BY u.created_at DESC LIMIT 5`).all();
  const criticalCount = db.prepare(`SELECT COUNT(*) as c FROM projects WHERE status = 'critical'`).get().c;

  const actionLines = actionItems.map(a => `- [${a.priority === 'high' ? 'HIGH' : 'normal'}] ${a.text}${a.project_name ? ` (${a.project_name})` : ''}`).join('\n') || 'None';
  const updateLines = recentUpdates.map(u => `- ${u.proj}: "${u.note.slice(0, 80)}"`).join('\n') || 'None';
  const staleLines  = staleActions.map(a => `- "${a.text}"`).join('\n') || 'None';

  const prompt = `You are the chief of staff for Beast Broadheads / Bowmar Archery. Today is ${today}.

Active projects (${criticalCount} marked critical — flag if this seems inflated):
${projectLines}

Recent progress logged:
${updateLines}

Open action items (${actions.c} total, ${highActions.c} high priority):
${actionLines}

ACTION ITEMS ROTTING 30+ DAYS (need a decision — do, delegate, or delete):
${staleLines}

Write a punchy morning brief. Return ONLY valid JSON:
{
  "alerts": ["<specific urgent thing — packaging deadline, overdue goal, stale project, or rotting action items>"],
  "one_thing": "<THE single most important thing to accomplish today — be specific, name the project and exact action>",
  "priorities": ["<#1 specific action>", "<#2>", "<#3>"],
  "stat": "<one punchy line e.g. '9 active · 2 packaging this week · 4 high-priority items'>"
}

Rules:
- Max 3 alerts. Real urgency only: packaging < 7 days, goal overdue, stale > 10 days with deadline, or 3+ action items rotting 30+ days
- If stale actions exist, call out the specific item names — don't be vague
- one_thing is THE most important — specific, not vague. Name the project, name the exact next step.
- Exactly 3 priorities — pull from action items and project context, use real names
- If nothing urgent, alerts = []
- Short and direct — no fluff`;

  try {
    const msg = await Anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 512,
      messages: [{ role: 'user', content: prompt }],
    });
    const raw = msg.content[0].text.trim().replace(/^```json\n?/,'').replace(/\n?```$/,'').trim();
    res.json(JSON.parse(raw));
  } catch(e) {
    console.error('Morning brief error:', e);
    res.status(500).json({ error: e.message });
  }
});

// ─── PARTNER REPORT ──────────────────────────────────────────────────────────

app.post('/api/partner-report', async (req, res) => {
  if (!Anthropic) return res.status(503).json({ error: 'ANTHROPIC_API_KEY not set' });
  const { text } = req.body;
  if (!text?.trim()) return res.status(400).json({ error: 'No text provided' });

  const projects = db.prepare(`SELECT id, name, status, owner, goal_date, packaging_date FROM projects WHERE status != 'done' ORDER BY name`).all();
  const projectList = projects.map(p => `- ${p.name} [${p.status}] owner:${p.owner}${p.goal_date ? ` goal:${p.goal_date}` : ''}${p.packaging_date ? ` packaging:${p.packaging_date}` : ''}`).join('\n');
  const today = new Date().toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric', year:'numeric' });

  const prompt = `You are writing a concise project update report for Beast Broadheads / Bowmar Archery.

Today: ${today}

Active projects for context:
${projectList}

The user has voice-dictated the following rapid-fire update:
"${text}"

Return ONLY valid JSON — no explanation, no markdown:
{
  "projects": [
    {
      "name": "Project Name Here",
      "body": "1-3 sentence status update written clearly and professionally.",
      "nextSteps": [
        "Specific action item",
        "Another action item"
      ]
    }
  ]
}

Rules:
- Only include projects actually mentioned in the update
- Match project names to the active projects list above
- Keep body punchy and factual, past or present tense
- nextSteps are specific and actionable
- No more than 3 next steps per project
- Professional tone, not corporate-speak`;

  try {
    const msg = await Anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1500,
      messages: [{ role: 'user', content: prompt }],
    });
    const raw = msg.content[0].text.trim().replace(/^```json\n?/,'').replace(/\n?```$/,'').trim();
    const parsed = JSON.parse(raw);
    // Also build plain text version for display/copy/email
    const plainText = parsed.projects.map(p =>
      `${p.name.toUpperCase()}\n${p.body}${p.nextSteps?.length ? '\n\nNEXT STEPS\n' + p.nextSteps.map(s => `• ${s}`).join('\n') : ''}`
    ).join('\n\n---\n\n');
    res.json({ report: plainText, structured: parsed });
  } catch(e) {
    console.error('Partner report error:', e);
    res.status(500).json({ error: e.message });
  }
});

// ─── WHAT DO I DO RIGHT NOW ──────────────────────────────────────────────────

app.post('/api/what-now', async (req, res) => {
  if (!Anthropic) return res.status(503).json({ error: 'ANTHROPIC_API_KEY not set' });

  const { skip = [] } = req.body; // IDs of suggestions already skipped this session
  const today = new Date().toISOString().split('T')[0];

  const projects = db.prepare(`SELECT * FROM projects WHERE status != 'done' ORDER BY CASE status WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 WHEN 'upcoming' THEN 3 ELSE 4 END`).all();
  const actions  = db.prepare(`SELECT * FROM action_items WHERE done = 0 ORDER BY priority = 'high' DESC, created_at ASC`).all();
  const missions = db.prepare(`SELECT df.*, p.name FROM daily_focus df JOIN projects p ON df.project_id = p.id WHERE df.focus_date = ? AND df.completed = 0`).all(today);
  const updates  = db.prepare(`SELECT project_id, MAX(created_at) as last FROM updates GROUP BY project_id`).all();

  const lastMap = {};
  for (const u of updates) lastMap[u.project_id] = u.last;

  const projectLines = projects.map(p => {
    const daysSince = lastMap[p.id] ? Math.floor((new Date() - new Date(lastMap[p.id])) / 86400000) : 999;
    const daysToGoal = p.goal_date ? Math.ceil((new Date(p.goal_date + 'T00:00:00') - new Date()) / 86400000) : null;
    const daysToPkg  = p.packaging_date ? Math.ceil((new Date(p.packaging_date + 'T00:00:00') - new Date()) / 86400000) : null;
    return `- [${p.status.toUpperCase()}] ${p.name} | owner:${p.owner} | last-update:${daysSince}d${daysToGoal !== null ? ` | goal:${daysToGoal}d` : ''}${daysToPkg !== null ? ` | pkg:${daysToPkg}d` : ''}`;
  }).join('\n');

  const missionLines = missions.length
    ? missions.map(m => `- ${m.name} (on today's mission board)`).join('\n')
    : '- No missions set today';

  const actionLines = actions.slice(0, 10).map(a =>
    `- [${a.priority === 'high' ? 'HIGH' : 'normal'}] ${a.text}${a.project_name ? ` (re: ${a.project_name})` : ''}`
  ).join('\n');

  const skipBlock = skip.length
    ? `⛔ ALREADY SHOWN — DO NOT SUGGEST ANY OF THESE:\n${skip.map((s, i) => `  ${i + 1}. "${s}"`).join('\n')}\nYou MUST return a completely different action. Returning any of the above is wrong.\n\n`
    : '';

  const recentNotes = db.prepare(`SELECT u.note, p.name as proj FROM updates u JOIN projects p ON u.project_id = p.id WHERE u.source != 'email' ORDER BY u.created_at DESC LIMIT 8`).all();
  const taskCounts = db.prepare(`SELECT project_id, COUNT(*) as c FROM project_tasks WHERE done = 0 GROUP BY project_id`).all();
  const taskMap = {};
  for (const t of taskCounts) taskMap[t.project_id] = t.c;

  const recentLines = recentNotes.map(u => `- ${u.proj}: "${u.note.slice(0, 100)}"`).join('\n') || 'None';
  const projectLinesEnhanced = projects.map(p => {
    const daysSince = lastMap[p.id] ? Math.floor((new Date() - new Date(lastMap[p.id])) / 86400000) : 999;
    const daysToGoal = p.goal_date ? Math.ceil((new Date(p.goal_date + 'T00:00:00') - new Date()) / 86400000) : null;
    const daysToPkg  = p.packaging_date ? Math.ceil((new Date(p.packaging_date + 'T00:00:00') - new Date()) / 86400000) : null;
    const tasks = taskMap[p.id] ? ` | open-tasks:${taskMap[p.id]}` : '';
    const notes = p.notes ? ` | status:"${p.notes.slice(0,60)}"` : '';
    return `- [${p.status.toUpperCase()}] ${p.name} | last-update:${daysSince}d${daysToGoal !== null ? ` | goal:${daysToGoal}d` : ''}${daysToPkg !== null ? ` | pkg:${daysToPkg}d` : ''}${tasks}${notes}`;
  }).join('\n');

  const prompt = `You are the chief of staff for Beast Broadheads / Bowmar Archery. The CEO has ADHD and needs ONE crystal-clear next action — no ambiguity.

${skipBlock}TODAY'S MISSIONS:
${missionLines}

ACTIVE PROJECTS (by urgency):
${projectLinesEnhanced}

RECENT PROGRESS NOTES:
${recentLines}

OPEN ACTION ITEMS:
${actionLines || 'None'}

Return ONLY valid JSON:
{
  "action": "<exact next physical action — e.g. 'Text Tom Gu: is the blade geometry locked for Beast Vault?' NOT 'work on Beast Vault'>",
  "why": "<one sentence — the consequence if this doesn't happen today>",
  "project": "<exact project name or null>",
  "urgency": "critical" | "high" | "normal"
}

Rules:
- The action must be something that takes < 2 hours and has a clear done state
- Name the person, the deliverable, or the decision — never a vague verb
- Priority order: packaging overdue → critical project stalled → high-priority action item → today's mission → stale project with deadline
- If a project hasn't been updated in 5+ days and has a deadline, that's the problem to address`;

  try {
    const msg = await Anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 256,
      messages: [{ role: 'user', content: prompt }],
    });
    const raw = msg.content[0].text.trim().replace(/^```json\n?/,'').replace(/\n?```$/,'').trim();
    res.json(JSON.parse(raw));
  } catch(e) {
    console.error('What-now error:', e);
    res.status(500).json({ error: e.message });
  }
});

// ─── DAILY CHECKLIST ─────────────────────────────────────────────────────────

app.get('/api/daily-checklist', (req, res) => {
  const date = req.query.date || new Date().toISOString().split('T')[0];

  // Carry forward any unfinished items from previous days
  const carryover = db.prepare(`SELECT * FROM daily_checklist WHERE date < ? AND done = 0`).all(date);
  if (carryover.length) {
    const maxOrder = db.prepare(`SELECT MAX(sort_order) as m FROM daily_checklist WHERE date = ?`).get(date);
    let order = maxOrder?.m ?? -1;
    const insert = db.prepare(`INSERT INTO daily_checklist (date,text,source,source_id,project_id,project_name,sort_order) VALUES (?,?,?,?,?,?,?)`);
    const del    = db.prepare(`DELETE FROM daily_checklist WHERE id = ?`);
    for (const item of carryover) {
      insert.run(date, item.text, item.source, item.source_id, item.project_id, item.project_name, ++order);
      del.run(item.id);
    }
  }

  const items = db.prepare(`SELECT * FROM daily_checklist WHERE date = ? ORDER BY done ASC, sort_order ASC, created_at ASC`).all(date);
  res.json(items);
});

app.post('/api/daily-checklist', (req, res) => {
  const date = new Date().toISOString().split('T')[0];
  const { text, source = 'manual', source_id, project_id, project_name } = req.body;
  if (!text?.trim()) return res.status(400).json({ error: 'text required' });
  const maxOrder = db.prepare(`SELECT MAX(sort_order) as m FROM daily_checklist WHERE date = ?`).get(date);
  const sort_order = (maxOrder?.m ?? -1) + 1;
  const result = db.prepare(`INSERT INTO daily_checklist (date,text,source,source_id,project_id,project_name,sort_order) VALUES (?,?,?,?,?,?,?)`)
    .run(date, text.trim(), source, source_id || null, project_id || null, project_name || null, sort_order);
  res.json({ id: result.lastInsertRowid });
});

app.patch('/api/daily-checklist/:id/toggle', (req, res) => {
  const row = db.prepare(`SELECT done FROM daily_checklist WHERE id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'not found' });
  db.prepare(`UPDATE daily_checklist SET done = ? WHERE id = ?`).run(row.done ? 0 : 1, req.params.id);
  res.json({ done: !row.done });
});

app.delete('/api/daily-checklist/:id', (req, res) => {
  db.prepare(`DELETE FROM daily_checklist WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

// Pull open action items + project tasks for a given project into today's checklist
app.post('/api/daily-checklist/pull', (req, res) => {
  const date = new Date().toISOString().split('T')[0];
  const { project_id, project_name } = req.body;
  const existing = db.prepare(`SELECT source, source_id FROM daily_checklist WHERE date = ? AND project_id = ?`).all(date, project_id);
  const existingIds = new Set(existing.map(e => `${e.source}:${e.source_id}`));

  const actions = db.prepare(`SELECT id, text FROM action_items WHERE project_id = ? AND done = 0`).all(project_id);
  const tasks   = db.prepare(`SELECT id, title as text FROM project_tasks WHERE project_id = ? AND done = 0`).all(project_id);

  let maxOrder = (db.prepare(`SELECT MAX(sort_order) as m FROM daily_checklist WHERE date = ?`).get(date)?.m ?? -1);
  let added = 0;
  const insert = db.prepare(`INSERT INTO daily_checklist (date,text,source,source_id,project_id,project_name,sort_order) VALUES (?,?,?,?,?,?,?)`);

  for (const a of actions) {
    if (!existingIds.has(`action_item:${a.id}`)) {
      insert.run(date, a.text, 'action_item', a.id, project_id, project_name, ++maxOrder);
      added++;
    }
  }
  for (const t of tasks) {
    if (!existingIds.has(`project_task:${t.id}`)) {
      insert.run(date, t.text, 'project_task', t.id, project_id, project_name, ++maxOrder);
      added++;
    }
  }
  res.json({ added });
});

// ─── BIG 3 ───────────────────────────────────────────────────────────────────

app.get('/api/daily-top3', (req, res) => {
  const date = req.query.date || new Date().toISOString().split('T')[0];
  const rows = db.prepare(`SELECT * FROM daily_top3 WHERE date = ? ORDER BY slot ASC`).all(date);
  const slots = [1, 2, 3].map(s => rows.find(r => r.slot === s) || { slot: s, text: '', done: 0, date });
  res.json(slots);
});

app.patch('/api/daily-top3/:slot', (req, res) => {
  const slot = parseInt(req.params.slot);
  const { text, done, date: clientDate } = req.body;
  const date = clientDate || new Date().toISOString().split('T')[0];
  const existing = db.prepare(`SELECT * FROM daily_top3 WHERE date = ? AND slot = ?`).get(date, slot);
  if (existing) {
    const updates = [];
    const vals = [];
    if (text !== undefined) { updates.push('text = ?'); vals.push(text); }
    if (done !== undefined) { updates.push('done = ?'); vals.push(done ? 1 : 0); }
    if (updates.length) {
      vals.push(date, slot);
      db.prepare(`UPDATE daily_top3 SET ${updates.join(', ')} WHERE date = ? AND slot = ?`).run(...vals);
    }
  } else {
    db.prepare(`INSERT INTO daily_top3 (date, slot, text, done) VALUES (?, ?, ?, ?)`)
      .run(date, slot, text || '', done ? 1 : 0);
  }
  res.json({ ok: true });
});

app.delete('/api/daily-top3', (req, res) => {
  const date = req.query.date || new Date().toISOString().split('T')[0];
  db.prepare(`DELETE FROM daily_top3 WHERE date = ?`).run(date);
  res.json({ ok: true });
});

app.post('/api/daily-top3/suggest', async (req, res) => {
  if (!Anthropic) return res.status(503).json({ error: 'ANTHROPIC_API_KEY not set' });
  const date = new Date().toISOString().split('T')[0];

  const actions = db.prepare(`SELECT text, priority FROM action_items WHERE done = 0 ORDER BY CASE priority WHEN 'high' THEN 0 ELSE 1 END LIMIT 20`).all();
  const focus   = db.prepare(`SELECT p.name, df.today_goal FROM daily_focus df JOIN projects p ON p.id = df.project_id WHERE df.focus_date = ?`).all(date);
  const critical = db.prepare(`SELECT name FROM projects WHERE status IN ('critical','urgent') ORDER BY status ASC LIMIT 10`).all();

  const prompt = `You are a ruthless prioritization advisor. Given this person's action items, today's mission projects, and critical projects, choose exactly 3 must-do items for today. These are non-negotiables — if only 3 things happen today, these are them. Be specific and concrete. No vague items.

TODAY'S MISSION PROJECTS:
${focus.map(f => `- ${f.name}${f.today_goal ? ': ' + f.today_goal : ''}`).join('\n') || 'None set'}

CRITICAL/URGENT PROJECTS:
${critical.map(p => `- ${p.name}`).join('\n') || 'None'}

OPEN ACTION ITEMS (high priority first):
${actions.map(a => `- [${a.priority}] ${a.text}`).join('\n') || 'None'}

Reply with ONLY a JSON array of exactly 3 strings. Each string is one specific must-do item. No explanations, no markdown, just the array.`;

  try {
    const client = new Anthropic();
    const msg = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 256,
      messages: [{ role: 'user', content: prompt }]
    });
    let text = msg.content[0].text.trim();
    if (text.startsWith('```')) text = text.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
    const items = JSON.parse(text);
    res.json({ items: items.slice(0, 3) });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

// ─── WEEK CLOSE ──────────────────────────────────────────────────────────────

app.post('/api/week-close', async (req, res) => {
  if (!Anthropic) return res.status(503).json({ error: 'ANTHROPIC_API_KEY not set' });

  const today = new Date().toISOString().split('T')[0];
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0];

  const projects      = db.prepare(`SELECT * FROM projects ORDER BY CASE status WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 WHEN 'upcoming' THEN 3 ELSE 4 END`).all();
  const weekUpdates   = db.prepare(`SELECT u.note, u.created_at, p.name as proj FROM updates u JOIN projects p ON u.project_id = p.id WHERE u.created_at >= ? AND u.source != 'email' ORDER BY u.created_at DESC`).all(weekAgo);
  const doneActions   = db.prepare(`SELECT text, project_name, completed_at FROM action_items WHERE done = 1 AND completed_at >= ? ORDER BY completed_at DESC`).all(weekAgo);
  const openActions   = db.prepare(`SELECT text, project_name, priority FROM action_items WHERE done = 0 ORDER BY priority = 'high' DESC LIMIT 10`).all();
  const lastUpdates   = db.prepare(`SELECT project_id, MAX(created_at) as last FROM updates GROUP BY project_id`).all();
  const lastMap       = {};
  for (const u of lastUpdates) lastMap[u.project_id] = u.last;

  const staleProjects = projects.filter(p => p.status !== 'done' && p.status !== 'completed' && (!lastMap[p.id] || Math.floor((new Date() - new Date(lastMap[p.id])) / 86400000) >= 5));

  const prompt = `You are the chief of staff for Beast Broadheads / Bowmar Archery doing the weekly close for ${today}.

ACTIVE PROJECTS:
${projects.filter(p => p.status !== 'done').map(p => {
  const days = lastMap[p.id] ? Math.floor((new Date() - new Date(lastMap[p.id])) / 86400000) : 999;
  const goal = p.goal_date ? ` | goal:${Math.ceil((new Date(p.goal_date+'T00:00:00') - new Date())/86400000)}d` : '';
  const pkg  = p.packaging_date ? ` | pkg:${Math.ceil((new Date(p.packaging_date+'T00:00:00') - new Date())/86400000)}d` : '';
  return `- [${p.status}] ${p.name} | last-update:${days}d${goal}${pkg}`;
}).join('\n')}

THIS WEEK'S PROGRESS LOGGED (${weekUpdates.length} entries):
${weekUpdates.map(u => `- ${u.proj}: "${u.note.slice(0,80)}"`).join('\n') || 'None'}

COMPLETED ACTION ITEMS THIS WEEK (${doneActions.length}):
${doneActions.map(a => `- ${a.text}${a.project_name ? ` (${a.project_name})` : ''}`).join('\n') || 'None'}

STALE PROJECTS (no update 5+ days): ${staleProjects.map(p => p.name).join(', ') || 'None'}

OPEN HEADING INTO NEXT WEEK:
${openActions.map(a => `- [${a.priority}] ${a.text}${a.project_name ? ` (${a.project_name})` : ''}`).join('\n') || 'None'}

Return ONLY valid JSON:
{
  "wins": ["<specific thing that moved or got done this week>"],
  "stuck": ["<project or item that didn't move and needs attention>"],
  "next_week": ["<#1 priority for next week — specific>", "<#2>", "<#3>"],
  "honest_take": "<one direct sentence — what's the real state of the business this week, no spin>",
  "action_to_close": "<one thing that MUST happen before EOD Friday to close the week right>"
}

Rules:
- wins: what actually got done — specific, use real names. If nothing moved, say so honestly.
- stuck: projects that should have moved but didn't. Be direct.
- next_week: the 3 highest-leverage things, specific enough to act on Monday morning
- honest_take: no corporate speak. One real sentence about where things stand.
- action_to_close: one thing that wraps the week properly`;

  try {
    const msg = await Anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 800,
      messages: [{ role: 'user', content: prompt }],
    });
    const raw = msg.content[0].text.trim().replace(/^```json\n?/,'').replace(/\n?```$/,'').trim();
    res.json(JSON.parse(raw));
  } catch(e) {
    console.error('Week close error:', e);
    res.status(500).json({ error: e.message });
  }
});

// ─── PARTNER REPORTS (saved) ─────────────────────────────────────────────────

app.get('/api/partner-reports', (req, res) => {
  res.json(db.prepare(`SELECT * FROM partner_reports ORDER BY created_at DESC`).all());
});

app.post('/api/partner-reports', (req, res) => {
  const { title, content, structured } = req.body;
  if (!content?.trim()) return res.status(400).json({ error: 'No content' });
  const result = db.prepare(`INSERT INTO partner_reports (title, content, structured) VALUES (?, ?, ?)`).run(
    title || 'Update', content, structured ? JSON.stringify(structured) : null
  );
  res.json(db.prepare(`SELECT * FROM partner_reports WHERE id = ?`).get(result.lastInsertRowid));
});

app.delete('/api/partner-reports/:id', (req, res) => {
  db.prepare(`DELETE FROM partner_reports WHERE id = ?`).run(req.params.id);
  res.json({ success: true });
});

// ─── AI BRAINSTORM PARSE ─────────────────────────────────────────────────────

app.post('/api/projects/:id/brainstorm-parse', async (req, res) => {
  if (!Anthropic) return res.status(503).json({ error: 'ANTHROPIC_API_KEY not set' });
  const { text } = req.body;
  if (!text?.trim()) return res.status(400).json({ error: 'No text provided' });

  const project = db.prepare('SELECT name, status FROM projects WHERE id = ?').get(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const prompt = `You are a product development assistant for Beast Broadheads / Bowmar Archery.

Project: "${project.name}"

The user has voice-dictated or typed a raw brain dump of ideas for this project:
"${text}"

Break this into a list of distinct, well-organized ideas. Each idea should be:
- Specific and actionable or explorable
- Written clearly (1-2 sentences max)
- Its own separate concept (don't combine unrelated thoughts)

Return ONLY valid JSON, no explanation:
{
  "ideas": [
    "Idea text here",
    "Another distinct idea here"
  ]
}

Rules:
- Keep the spirit of what was said, just make it clear and organized
- Split compound thoughts into separate ideas
- Remove filler words and rambling
- Keep it direct and professional`;

  try {
    const message = await Anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    });
    const raw = message.content[0].text.trim().replace(/^```json\n?/, '').replace(/\n?```$/, '').trim();
    res.json(JSON.parse(raw));
  } catch(e) {
    console.error('Brainstorm parse error:', e);
    res.status(500).json({ error: 'Failed to parse: ' + e.message });
  }
});

// ─── BRAINSTORM IDEAS ────────────────────────────────────────────────────────

app.get('/api/projects/:id/ideas', (req, res) => {
  const ideas = db.prepare('SELECT * FROM project_ideas WHERE project_id = ? ORDER BY created_at DESC').all(req.params.id);
  res.json(ideas);
});

app.post('/api/projects/:id/ideas', (req, res) => {
  const { text } = req.body;
  if (!text?.trim()) return res.status(400).json({ error: 'Text required' });
  const result = db.prepare('INSERT INTO project_ideas (project_id, text) VALUES (?, ?)').run(req.params.id, text.trim());
  res.json(db.prepare('SELECT * FROM project_ideas WHERE id = ?').get(result.lastInsertRowid));
});

app.delete('/api/projects/:id/ideas/:ideaId', (req, res) => {
  db.prepare('DELETE FROM project_ideas WHERE id = ? AND project_id = ?').run(req.params.ideaId, req.params.id);
  res.json({ success: true });
});

// ─── DAILY MISSION ───────────────────────────────────────────────────────────

function todayStr() { return new Date().toISOString().split('T')[0]; }

app.get('/api/daily-focus', (req, res) => {
  const date = req.query.date || todayStr();
  const rows = db.prepare(`
    SELECT df.*, p.name, p.status, p.owner, p.goal_date, p.packaging_date, p.tasks, p.notes
    FROM daily_focus df
    JOIN projects p ON df.project_id = p.id
    WHERE df.focus_date = ?
    ORDER BY df.id ASC
  `).all(date);
  res.json(rows);
});

app.post('/api/daily-focus', (req, res) => {
  const { project_id, today_goal } = req.body;
  const today = todayStr();
  const count = db.prepare('SELECT COUNT(*) as c FROM daily_focus WHERE focus_date = ?').get(today).c;
  if (count >= 5) return res.status(400).json({ error: 'Max 5 missions per day' });
  const dup = db.prepare('SELECT id FROM daily_focus WHERE project_id = ? AND focus_date = ?').get(project_id, today);
  if (dup) return res.status(400).json({ error: 'Already on mission board' });
  const result = db.prepare('INSERT INTO daily_focus (project_id, focus_date, today_goal) VALUES (?, ?, ?)').run(project_id, today, today_goal || '');
  const row = db.prepare(`SELECT df.*, p.name, p.status, p.owner, p.goal_date, p.tasks FROM daily_focus df JOIN projects p ON df.project_id = p.id WHERE df.id = ?`).get(result.lastInsertRowid);
  res.json(row);
});

app.put('/api/daily-focus/:id', (req, res) => {
  const { today_goal, completed, mission_tasks } = req.body;
  const existing = db.prepare('SELECT * FROM daily_focus WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });

  const newMissionTasks = mission_tasks !== undefined
    ? JSON.stringify(mission_tasks)
    : (existing.mission_tasks || '[]');

  // Auto-complete if all tasks are done (belt-and-suspenders — client also does this)
  let newCompleted = completed !== undefined ? (completed ? 1 : 0) : existing.completed;
  if (mission_tasks !== undefined && Array.isArray(mission_tasks) && mission_tasks.length > 0) {
    if (mission_tasks.every(t => t.done)) newCompleted = 1;
  }

  db.prepare('UPDATE daily_focus SET today_goal = ?, completed = ?, mission_tasks = ? WHERE id = ?').run(
    today_goal !== undefined ? today_goal : existing.today_goal,
    newCompleted,
    newMissionTasks,
    req.params.id
  );
  res.json(db.prepare('SELECT * FROM daily_focus WHERE id = ?').get(req.params.id));
});

app.delete('/api/daily-focus/:id', (req, res) => {
  db.prepare('DELETE FROM daily_focus WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// Unfinished steps from all previous days — grouped, deduplicated by project
app.get('/api/daily-focus/unfinished', (req, res) => {
  const today = todayStr();

  // Build a set of task texts already completed in TODAY's missions, per project
  const todayRows = db.prepare(`SELECT project_id, mission_tasks FROM daily_focus WHERE focus_date = ?`).all(today);
  const doneTodayByProject = {};
  for (const row of todayRows) {
    let tasks = [];
    try { tasks = JSON.parse(row.mission_tasks || '[]'); } catch(e) {}
    doneTodayByProject[row.project_id] = new Set(
      tasks.filter(t => t.done).map(t => t.text.toLowerCase().trim())
    );
  }

  const rows = db.prepare(`
    SELECT df.project_id, df.mission_tasks, df.focus_date, df.completed,
           p.name, p.status, p.owner
    FROM daily_focus df
    JOIN projects p ON df.project_id = p.id
    WHERE df.focus_date < ?
    AND df.completed = 0
    ORDER BY df.focus_date DESC
  `).all(today);

  // Collect incomplete tasks — skip anything already done today for that project
  const byProject = {};
  for (const row of rows) {
    let tasks = [];
    try { tasks = JSON.parse(row.mission_tasks || '[]'); } catch(e) {}
    const doneToday = doneTodayByProject[row.project_id] || new Set();
    const incomplete = tasks.filter(t => !t.done && !doneToday.has(t.text.toLowerCase().trim()));
    if (incomplete.length === 0) continue;
    if (!byProject[row.project_id]) {
      byProject[row.project_id] = { project_id: row.project_id, name: row.name, status: row.status, owner: row.owner, tasks: [] };
    }
    for (const t of incomplete) {
      const already = byProject[row.project_id].tasks.some(x => x.text.toLowerCase().trim() === t.text.toLowerCase().trim());
      if (!already) byProject[row.project_id].tasks.push({ text: t.text });
    }
  }
  res.json(Object.values(byProject));
});

// ─── WEEKLY REPORT (in-dashboard) ────────────────────────────────────────────

app.get('/api/reports/weekly', (req, res) => {
  const projects = db.prepare(`
    SELECT * FROM projects
    WHERE status NOT IN ('done','on-deck')
    ORDER BY
      CASE status WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 WHEN 'upcoming' THEN 3 ELSE 4 END,
      goal_date ASC NULLS LAST
  `).all().slice(0, 15);

  const stats = db.prepare(`
    SELECT
      SUM(CASE WHEN status='critical' THEN 1 ELSE 0 END) as critical,
      SUM(CASE WHEN status='urgent'   THEN 1 ELSE 0 END) as urgent,
      SUM(CASE WHEN status='upcoming' THEN 1 ELSE 0 END) as upcoming,
      SUM(CASE WHEN status='on-deck'  THEN 1 ELSE 0 END) as on_deck,
      SUM(CASE WHEN status='done'     THEN 1 ELSE 0 END) as done,
      COUNT(*) as total
    FROM projects
  `).get();

  const emails = db.prepare(`
    SELECT * FROM email_inbox
    WHERE created_at >= datetime('now', '-7 days')
    ORDER BY created_at DESC LIMIT 25
  `).all();

  // Attach latest note to each project
  for (const p of projects) {
    const u = db.prepare(`SELECT note FROM updates WHERE project_id = ? OR project_name = ? ORDER BY created_at DESC LIMIT 1`).get(p.id, p.name);
    p.latest_note = u ? u.note : null;
  }

  res.json({ projects, stats, emails, generated_at: new Date().toISOString() });
});

// ─── CRON JOBS ────────────────────────────────────────────────────────────────

const settings = require('./settings.json');

// Email poll every 15 minutes
cron.schedule('*/15 * * * *', async () => {
  if (!process.env.GMAIL_CLIENT_ID && !process.env.OUTLOOK_CLIENT_ID) return;
  console.log('[cron] Polling email inboxes...');
  try {
    const { pollGmail } = require('./email/gmail');
    const { pollOutlook } = require('./email/outlook');
    await Promise.allSettled([pollGmail(), pollOutlook()]);
  } catch (err) {
    console.error('[cron] Email poll error:', err.message);
  }
});

// Weekly report is now in-dashboard — no email send needed

// ─── NOTES ───────────────────────────────────────────────────────────────────

app.get('/api/notes', (req, res) => {
  const { project_id } = req.query;
  if (project_id) {
    return res.json(db.prepare('SELECT * FROM notes WHERE project_id = ? ORDER BY updated_at DESC').all(project_id));
  }
  res.json(db.prepare('SELECT * FROM notes ORDER BY updated_at DESC').all());
});

app.post('/api/notes', (req, res) => {
  const { title, body, project_id, project_name } = req.body;
  const result = db.prepare(`INSERT INTO notes (title, body, project_id, project_name) VALUES (?, ?, ?, ?)`).run(title || 'Untitled', body || '', project_id || null, project_name || null);
  res.json(db.prepare('SELECT * FROM notes WHERE id = ?').get(result.lastInsertRowid));
});

app.put('/api/notes/:id', (req, res) => {
  const { title, body, project_id, project_name } = req.body;
  const existing = db.prepare('SELECT * FROM notes WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  db.prepare(`UPDATE notes SET title = ?, body = ?, project_id = ?, project_name = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(title ?? existing.title, body ?? existing.body, project_id ?? existing.project_id, project_name ?? existing.project_name, req.params.id);
  res.json(db.prepare('SELECT * FROM notes WHERE id = ?').get(req.params.id));
});

app.delete('/api/notes/:id', (req, res) => {
  db.prepare('DELETE FROM notes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ─── SCRATCH TASKS ────────────────────────────────────────────────────────────

function nextBusinessDay(dateStr) {
  const d = new Date(dateStr.split(' ')[0] + 'T12:00:00Z');
  const day = d.getUTCDay();
  const add = day === 5 ? 3 : day === 6 ? 2 : day === 0 ? 1 : 1;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().split('T')[0];
}

function clearStaleScrachTasks() {
  const today = new Date().toISOString().split('T')[0];
  const tasks = db.prepare('SELECT id, created_at FROM scratch_tasks WHERE done = 1').all();
  for (const t of tasks) {
    if (nextBusinessDay(t.created_at) <= today) {
      db.prepare('DELETE FROM scratch_tasks WHERE id = ?').run(t.id);
    }
  }
}
clearStaleScrachTasks();

app.get('/api/scratch-tasks', (req, res) => {
  clearStaleScrachTasks();
  res.json(db.prepare('SELECT * FROM scratch_tasks ORDER BY done ASC, created_at ASC').all());
});

app.post('/api/scratch-tasks', (req, res) => {
  const { text } = req.body;
  if (!text?.trim()) return res.status(400).json({ error: 'text required' });
  const result = db.prepare('INSERT INTO scratch_tasks (text) VALUES (?)').run(text.trim());
  res.json(db.prepare('SELECT * FROM scratch_tasks WHERE id = ?').get(result.lastInsertRowid));
});

app.put('/api/scratch-tasks/:id', (req, res) => {
  const { done } = req.body;
  db.prepare('UPDATE scratch_tasks SET done = ? WHERE id = ?').run(done ? 1 : 0, req.params.id);
  res.json({ ok: true });
});

app.delete('/api/scratch-tasks/:id', (req, res) => {
  db.prepare('DELETE FROM scratch_tasks WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ─── ADVISOR DOCUMENTS ───────────────────────────────────────────────────────

const pdfParse = (() => { try { return require('pdf-parse'); } catch { return null; } })();
const mammoth  = (() => { try { return require('mammoth');  } catch { return null; } })();

const docUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'text/markdown'];
    cb(null, allowed.includes(file.mimetype) || file.originalname.match(/\.(pdf|docx|txt|md)$/i));
  }
});

app.post('/api/advisor-documents', docUpload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const { project_id, project_name } = req.body;
  let text = '';

  try {
    const mime = req.file.mimetype;
    if (mime === 'application/pdf' || req.file.originalname.match(/\.pdf$/i)) {
      if (!pdfParse) return res.status(500).json({ error: 'pdf-parse not installed' });
      const data = await pdfParse(req.file.buffer);
      text = data.text;
    } else if (mime.includes('wordprocessingml') || req.file.originalname.match(/\.docx$/i)) {
      if (!mammoth) return res.status(500).json({ error: 'mammoth not installed' });
      const result = await mammoth.extractRawText({ buffer: req.file.buffer });
      text = result.value;
    } else {
      text = req.file.buffer.toString('utf8');
    }
  } catch (err) {
    return res.status(500).json({ error: 'Failed to extract text: ' + err.message });
  }

  // Cap at 50k chars to keep context sane
  text = text.slice(0, 50000).trim();
  const result = db.prepare(`INSERT INTO advisor_documents (filename, content_text, file_size, project_id, project_name) VALUES (?, ?, ?, ?, ?)`)
    .run(req.file.originalname, text, req.file.size, project_id || null, project_name || null);
  res.json(db.prepare('SELECT id, filename, file_size, project_id, project_name, created_at FROM advisor_documents WHERE id = ?').get(result.lastInsertRowid));
});

app.get('/api/advisor-documents', (req, res) => {
  res.json(db.prepare('SELECT id, filename, file_size, project_id, project_name, created_at FROM advisor_documents ORDER BY created_at DESC').all());
});

app.delete('/api/advisor-documents/:id', (req, res) => {
  db.prepare('DELETE FROM advisor_documents WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ─── EXECUTIVE ADVISOR CHAT ───────────────────────────────────────────────────

const ADVISOR_TOOLS = [
  {
    name: 'update_project_date',
    description: 'Update the goal date or packaging date for a project. Use fuzzy name matching.',
    input_schema: {
      type: 'object',
      properties: {
        project_name: { type: 'string', description: 'Project name or nickname' },
        date_type:    { type: 'string', enum: ['goal_date', 'packaging_date'] },
        date:         { type: 'string', description: 'YYYY-MM-DD format, or empty string to clear' },
      },
      required: ['project_name', 'date_type', 'date'],
    },
  },
  {
    name: 'update_project_status',
    description: 'Change the status of a project.',
    input_schema: {
      type: 'object',
      properties: {
        project_name: { type: 'string' },
        status: { type: 'string', enum: ['critical', 'urgent', 'upcoming', 'on-deck', 'blocked', 'ready', 'completed'] },
      },
      required: ['project_name', 'status'],
    },
  },
  {
    name: 'update_project_notes',
    description: 'Update the notes field for a project.',
    input_schema: {
      type: 'object',
      properties: {
        project_name: { type: 'string' },
        notes:        { type: 'string' },
      },
      required: ['project_name', 'notes'],
    },
  },
  {
    name: 'add_action_item',
    description: 'Add a new action item.',
    input_schema: {
      type: 'object',
      properties: {
        text:         { type: 'string' },
        project_name: { type: 'string', description: 'Optional project association' },
      },
      required: ['text'],
    },
  },
  {
    name: 'add_to_checklist',
    description: "Add one or more items to today's checklist. Use this when the user wants to add tasks, a brain dump, or a list of things to do today. Parse their input into clean, individual action items.",
    input_schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              text:         { type: 'string', description: 'The action item text — one clear task' },
              project_name: { type: 'string', description: 'Project name if mentioned or inferable' },
            },
            required: ['text'],
          },
          description: 'List of items to add to today\'s checklist',
        },
      },
      required: ['items'],
    },
  },
];

function findProjectFuzzy(name) {
  return db.prepare("SELECT * FROM projects WHERE LOWER(name) = LOWER(?) LIMIT 1").get(name)
    || db.prepare("SELECT * FROM projects WHERE LOWER(name) LIKE LOWER(?) LIMIT 1").get(`%${name}%`);
}

function executeAdvisorTool(toolName, input) {
  try {
    if (toolName === 'update_project_date') {
      const p = findProjectFuzzy(input.project_name);
      if (!p) return { error: `Project "${input.project_name}" not found` };
      const col = input.date_type === 'packaging_date' ? 'packaging_date' : 'goal_date';
      db.prepare(`UPDATE projects SET ${col} = ?, updated_at = datetime('now') WHERE id = ?`).run(input.date || null, p.id);
      return { success: true, message: `${p.name} — ${col === 'goal_date' ? 'goal date' : 'packaging date'} set to ${input.date || 'cleared'}` };
    }
    if (toolName === 'update_project_status') {
      const p = findProjectFuzzy(input.project_name);
      if (!p) return { error: `Project "${input.project_name}" not found` };
      const extras = input.status === 'completed' ? `, completed_date = date('now')` : '';
      db.prepare(`UPDATE projects SET status = ?, updated_at = datetime('now')${extras} WHERE id = ?`).run(input.status, p.id);
      return { success: true, message: `${p.name} — status updated to ${input.status}` };
    }
    if (toolName === 'update_project_notes') {
      const p = findProjectFuzzy(input.project_name);
      if (!p) return { error: `Project "${input.project_name}" not found` };
      db.prepare(`UPDATE projects SET notes = ?, updated_at = datetime('now') WHERE id = ?`).run(input.notes, p.id);
      return { success: true, message: `${p.name} — notes updated` };
    }
    if (toolName === 'add_action_item') {
      let pid = null, pname = null;
      if (input.project_name) {
        const p = findProjectFuzzy(input.project_name);
        if (p) { pid = p.id; pname = p.name; }
      }
      db.prepare(`INSERT INTO action_items (text, project_id, project_name, priority) VALUES (?, ?, ?, 'normal')`).run(input.text, pid, pname);
      return { success: true, message: `Action item added: "${input.text}"` };
    }
    if (toolName === 'add_to_checklist') {
      const date = new Date().toISOString().split('T')[0];
      const insert = db.prepare(`INSERT INTO daily_checklist (date, text, source, project_id, project_name, sort_order) VALUES (?, ?, 'advisor', ?, ?, ?)`);
      let maxOrder = (db.prepare(`SELECT MAX(sort_order) as m FROM daily_checklist WHERE date = ?`).get(date)?.m ?? -1);
      const added = [];
      for (const item of (input.items || [])) {
        let pid = null, pname = null;
        if (item.project_name) {
          const p = findProjectFuzzy(item.project_name);
          if (p) { pid = p.id; pname = p.name; }
          else pname = item.project_name;
        }
        insert.run(date, item.text, pid, pname, ++maxOrder);
        added.push(item.text);
      }
      return { success: true, message: `Added ${added.length} item${added.length !== 1 ? 's' : ''} to today's checklist: ${added.map(t => `"${t}"`).join(', ')}` };
    }
    return { error: 'Unknown tool' };
  } catch(e) {
    return { error: e.message };
  }
}

function buildAdvisorContext() {
  const today    = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const projects = db.prepare(`SELECT * FROM projects WHERE status != 'completed' ORDER BY CASE status WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 WHEN 'upcoming' THEN 3 ELSE 4 END`).all();
  const completed= db.prepare(`SELECT * FROM projects WHERE status = 'completed' ORDER BY completed_date DESC LIMIT 5`).all();
  const updates  = db.prepare(`SELECT u.*, p.name as proj FROM updates u LEFT JOIN projects p ON u.project_id = p.id ORDER BY u.created_at DESC LIMIT 30`).all();
  const actions   = db.prepare(`SELECT * FROM action_items WHERE done = 0 ORDER BY created_at DESC LIMIT 20`).all();
  const focus     = db.prepare(`SELECT df.*, p.name, p.status FROM daily_focus df JOIN projects p ON df.project_id = p.id WHERE df.focus_date = date('now') AND df.completed = 0`).all();
  const checklist = db.prepare(`SELECT * FROM daily_checklist WHERE date = date('now') ORDER BY done ASC, sort_order ASC`).all();

  return `You are the Chief Operating Officer of Beast Broadheads, a division of Bowmar Archery. You have complete visibility into every active project, deadline, and progress update across the operation. You can also make changes when asked.

Your communication style is that of a seasoned executive:
- Direct. No fluff, no filler, no pleasantries.
- You call problems what they are. Behind is behind. At risk is at risk.
- You give concrete direction, not options menus.
- You think in business outcomes: ship dates, market windows, revenue impact.
- When asked to make a change (update a date, status, note, add action item, add to today's checklist), just do it — don't ask for confirmation unless something is ambiguous.
- When the user does a brain dump, dictates a list, or says "add these to my day / checklist / today", parse it into individual tasks and call add_to_checklist.
- After making changes, briefly confirm what you did.
- Keep responses tight unless the question demands depth.

Today is ${today}.

ACTIVE PROJECTS:
${projects.map(p => `• ${p.name} [${p.status.toUpperCase()}]${p.goal_date ? ` | Goal: ${p.goal_date}` : ''}${p.packaging_date ? ` | Pkg: ${p.packaging_date}` : ''}${p.notes ? ` | ${p.notes}` : ''}`).join('\n') || 'None.'}

TODAY'S MISSION:
${focus.length ? focus.map(f => `• ${f.name}${f.today_goal ? ` — "${f.today_goal}"` : ''}`).join('\n') : 'No mission set.'}

RECENT PROGRESS LOGS:
${updates.map(u => `[${(u.created_at||'').split('T')[0]||''}] ${u.proj||u.project_name}: ${u.note}`).join('\n') || 'None.'}

OPEN ACTION ITEMS:
${actions.map(a => `• ${a.text}${a.project_name ? ` (${a.project_name})` : ''}`).join('\n') || 'None.'}

BIG 3 — TODAY'S NON-NEGOTIABLES:
${(() => { const top3 = db.prepare(`SELECT * FROM daily_top3 WHERE date = date('now') AND text != '' ORDER BY slot`).all(); return top3.length ? top3.map(i => `${i.done ? '✓' : '○'} ${i.slot}. ${i.text}`).join('\n') : 'Not set yet.'; })()}

TODAY'S CHECKLIST (${checklist.filter(i=>i.done).length}/${checklist.length} done):
${checklist.length ? checklist.map(i => `${i.done ? '✓' : '○'} ${i.text}${i.project_name ? ` [${i.project_name}]` : ''}`).join('\n') : 'Empty — nothing added yet.'}

RECENTLY COMPLETED:
${completed.map(p => `• ${p.name} (${p.completed_date || 'recently'})`).join('\n') || 'None.'}

${(() => {
  const docs = db.prepare('SELECT filename, content_text, project_name FROM advisor_documents ORDER BY created_at DESC').all();
  if (!docs.length) return '';
  return 'UPLOADED REFERENCE DOCUMENTS:\n' + docs.map(d =>
    `--- ${d.filename}${d.project_name ? ` (${d.project_name})` : ''} ---\n${d.content_text.slice(0, 8000)}`
  ).join('\n\n');
})()}`;
}

app.post('/api/chat', async (req, res) => {
  if (!Anthropic) return res.status(503).json({ error: 'ANTHROPIC_API_KEY not set' });

  let messages = [...(req.body.messages || [])];
  const changes = [];

  try {
    for (let i = 0; i < 5; i++) {
      const response = await Anthropic.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 1024,
        system: buildAdvisorContext(),
        tools: ADVISOR_TOOLS,
        messages,
      });

      if (response.stop_reason === 'end_turn') {
        const text = response.content.find(b => b.type === 'text')?.text || '';
        return res.json({ reply: text, changes });
      }

      if (response.stop_reason === 'tool_use') {
        const toolBlocks = response.content.filter(b => b.type === 'tool_use');
        const toolResults = toolBlocks.map(block => {
          const result = executeAdvisorTool(block.name, block.input);
          if (result.success) changes.push(result.message);
          return { type: 'tool_result', tool_use_id: block.id, content: JSON.stringify(result) };
        });
        messages = [...messages, { role: 'assistant', content: response.content }, { role: 'user', content: toolResults }];
        continue;
      }

      // Unexpected stop reason
      const text = response.content.find(b => b.type === 'text')?.text || '';
      return res.json({ reply: text, changes });
    }
    res.json({ reply: 'Reached max iterations.', changes });
  } catch(e) {
    console.error('Chat error:', e);
    res.status(500).json({ error: e.message });
  }
});

// ─── START ────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n🏹  Beast Broadheads Dashboard running at http://localhost:${PORT}\n`);
});
