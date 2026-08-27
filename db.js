const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'beast.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`PRAGMA journal_mode = WAL`);
db.exec(`PRAGMA foreign_keys = ON`);

db.exec(`
  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    status TEXT DEFAULT 'upcoming',
    goal_date TEXT,
    packaging_date TEXT,
    owner TEXT DEFAULT 'Unassigned',
    tasks TEXT DEFAULT '0/7',
    notes TEXT,
    completed_date TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS updates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER,
    project_name TEXT,
    status TEXT,
    owner TEXT,
    tasks TEXT,
    note TEXT,
    source TEXT DEFAULT 'manual',
    email_subject TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS project_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    done INTEGER DEFAULT 0,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS email_inbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id TEXT UNIQUE,
    source TEXT NOT NULL,
    sender_name TEXT,
    sender_email TEXT,
    subject TEXT,
    body_preview TEXT,
    matched_project_id INTEGER,
    matched_project_name TEXT,
    extracted_note TEXT,
    confidence TEXT DEFAULT 'low',
    review_status TEXT DEFAULT 'pending',
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

function seedIfEmpty() {
  const row = db.prepare('SELECT COUNT(*) as c FROM projects').get();
  if (row.c > 0) return;

  const seedPath = path.join(__dirname, 'beast_broadheads_seed.json');
  if (!fs.existsSync(seedPath)) {
    console.log('No seed file found, skipping.');
    return;
  }

  const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  const insert = db.prepare(`
    INSERT INTO projects (name, status, goal_date, packaging_date, owner, tasks, notes, completed_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const p of seed) {
    insert.run(
      p.name,
      p.status || 'upcoming',
      p.goal_date || null,
      p.packaging_date || null,
      p.owner || 'Unassigned',
      p.tasks || '0/7',
      p.notes || '',
      p.completed_date || null
    );
  }
  console.log(`Seeded database with ${seed.length} projects.`);
}

// OAuth token storage — survives Railway redeploys
db.exec(`
  CREATE TABLE IF NOT EXISTS oauth_tokens (
    provider TEXT PRIMARY KEY,
    token_json TEXT NOT NULL,
    updated_at TEXT DEFAULT (datetime('now'))
  );
`);

// Add task detail columns if they don't exist (safe to run on existing DB)
try { db.exec('ALTER TABLE project_tasks ADD COLUMN assigned_to TEXT'); } catch(e) {}
try { db.exec('ALTER TABLE project_tasks ADD COLUMN note TEXT DEFAULT \'\''); } catch(e) {}

// Add packaging checklist column (JSON blob per project)
try { db.exec("ALTER TABLE projects ADD COLUMN packaging_checklist TEXT DEFAULT '{}'"); } catch(e) {}

// Add assigned_to to action_items
try { db.exec("ALTER TABLE action_items ADD COLUMN assigned_to TEXT"); } catch(e) {}

// Saved partner reports
db.exec(`
  CREATE TABLE IF NOT EXISTS partner_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);
try { db.exec("ALTER TABLE partner_reports ADD COLUMN structured TEXT"); } catch(e) {}

// Brainstorm ideas — per-project loose idea capture
db.exec(`
  CREATE TABLE IF NOT EXISTS project_ideas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
  );
`);

// Action Items — misc to-dos that don't need a full project
db.exec(`
  CREATE TABLE IF NOT EXISTS action_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL,
    done INTEGER DEFAULT 0,
    priority TEXT DEFAULT 'normal',
    project_id INTEGER,
    project_name TEXT,
    due_date TEXT,
    completed_at TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

// Daily Mission — up to 5 focus projects per day
db.exec(`
  CREATE TABLE IF NOT EXISTS daily_focus (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    focus_date TEXT NOT NULL,
    today_goal TEXT DEFAULT '',
    mission_tasks TEXT DEFAULT '[]',
    completed INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
  );
`);
try { db.exec("ALTER TABLE daily_focus ADD COLUMN mission_tasks TEXT DEFAULT '[]'"); } catch(e) {}

// Scratch tasks — replaces the post-it note on the desk
db.exec(`
  CREATE TABLE IF NOT EXISTS scratch_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL,
    done INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

// Notes — general or project-tied, not brainstorms or progress
db.exec(`
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL DEFAULT 'Untitled',
    body TEXT DEFAULT '',
    project_id INTEGER,
    project_name TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );
`);

// Daily Checklist — today's flat execution list, resets each day
db.exec(`
  CREATE TABLE IF NOT EXISTS daily_checklist (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    text TEXT NOT NULL,
    done INTEGER DEFAULT 0,
    source TEXT DEFAULT 'manual',
    source_id INTEGER,
    project_id INTEGER,
    project_name TEXT,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

// Big 3 — daily non-negotiables, one row per slot per day
db.exec(`
  CREATE TABLE IF NOT EXISTS daily_top3 (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    slot INTEGER NOT NULL,
    text TEXT NOT NULL DEFAULT '',
    done INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(date, slot)
  );
`);

// Documents uploaded to Executive Advisor
db.exec(`
  CREATE TABLE IF NOT EXISTS advisor_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    content_text TEXT NOT NULL DEFAULT '',
    file_size INTEGER DEFAULT 0,
    project_id INTEGER,
    project_name TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

seedIfEmpty();

// Fix any old daily_focus rows where all tasks are done but completed = 0
{
  const rows = db.prepare(`SELECT id, mission_tasks FROM daily_focus WHERE completed = 0`).all();
  const fix  = db.prepare(`UPDATE daily_focus SET completed = 1 WHERE id = ?`);
  for (const row of rows) {
    try {
      const tasks = JSON.parse(row.mission_tasks || '[]');
      if (tasks.length > 0 && tasks.every(t => t.done)) {
        fix.run(row.id);
      }
    } catch(e) {}
  }
}

// Sync every project's task count from the actual project_tasks table on startup
// This keeps "X/Y" accurate even if tasks were added/removed outside the task UI
{
  const projects = db.prepare('SELECT id FROM projects').all();
  const countAll  = db.prepare('SELECT COUNT(*) as c FROM project_tasks WHERE project_id = ?');
  const countDone = db.prepare('SELECT COUNT(*) as c FROM project_tasks WHERE project_id = ? AND done = 1');
  const update    = db.prepare('UPDATE projects SET tasks = ? WHERE id = ?');
  for (const p of projects) {
    const total = countAll.get(p.id).c;
    const done  = countDone.get(p.id).c;
    update.run(`${done}/${total}`, p.id);
  }
}

module.exports = db;
