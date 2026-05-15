require('dotenv').config();
const express = require('express');
const path = require('path');
const cron = require('node-cron');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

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
  const { name, status, goal_date, packaging_date, owner, tasks, notes, completed_date } = req.body;
  const existing = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Project not found' });

  const resolvedCompletedDate = status === 'done' && !existing.completed_date
    ? (completed_date || new Date().toISOString().split('T')[0])
    : (status !== 'done' ? null : existing.completed_date);

  db.prepare(`
    UPDATE projects SET
      name = ?, status = ?, goal_date = ?, packaging_date = ?,
      owner = ?, tasks = ?, notes = ?, completed_date = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    name ?? existing.name,
    status ?? existing.status,
    goal_date !== undefined ? goal_date : existing.goal_date,
    packaging_date !== undefined ? packaging_date : existing.packaging_date,
    owner ?? existing.owner,
    tasks ?? existing.tasks,
    notes !== undefined ? notes : existing.notes,
    resolvedCompletedDate,
    id
  );
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  res.json(project);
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
  if (project_id) {
    const updates = db.prepare('SELECT * FROM updates WHERE project_id = ? ORDER BY created_at DESC LIMIT ?').all(project_id, limit);
    return res.json(updates);
  }
  const updates = db.prepare('SELECT * FROM updates ORDER BY created_at DESC LIMIT ?').all(limit);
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

// ─── MANUAL REPORT TRIGGER ───────────────────────────────────────────────────

app.post('/api/reports/send-test', async (req, res) => {
  if (!process.env.EMAIL_PASS) {
    return res.status(400).json({ error: 'EMAIL_PASS not set — add it in Railway variables first.' });
  }
  try {
    const { sendWeeklyReport } = require('./email/weekly');
    await sendWeeklyReport();
    res.json({ success: true, message: 'Test report sent! Check both inboxes.' });
  } catch (err) {
    console.error('[report] Test send error:', err.message);
    res.status(500).json({ error: err.message });
  }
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

// Weekly report — Monday 7 AM Central
cron.schedule(settings.weekly_report.cron, async () => {
  if (!process.env.EMAIL_PASS) return;
  console.log('[cron] Sending weekly report...');
  try {
    const { sendWeeklyReport } = require('./email/weekly');
    await sendWeeklyReport();
  } catch (err) {
    console.error('[cron] Weekly report error:', err.message);
  }
}, { timezone: settings.weekly_report.timezone });

// ─── START ────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n🏹  Beast Broadheads Dashboard running at http://localhost:${PORT}\n`);
});
