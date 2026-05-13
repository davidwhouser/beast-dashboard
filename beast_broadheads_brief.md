# Beast Broadheads — Project Management App Brief

## Overview
Build a full-stack internal project management web app for Beast Broadheads / Bowmar Archery. This replaces a Google Sheet. The attached `beast_broadheads_dashboard.html` file is the exact visual reference — match the design as closely as possible.

---

## Stack
- **Backend:** Node.js with Express
- **Database:** SQLite (via better-sqlite3)
- **Frontend:** HTML/CSS/JS (no framework needed — vanilla is fine)
- **Email Sending:** Nodemailer with Gmail SMTP
- **Email Reading:** Gmail API (OAuth2) to watch inbox
- **Hosting target:** Railway.app

---

## Design
- Dark theme, background #080808
- Orange accent color #e8621a
- Fonts: Bebas Neue (headings) + DM Sans (body) from Google Fonts
- Match the attached HTML file visually — it is the design source of truth
- Premium, executive feel — this is a $500M company

---

## Core Features

### 1. Dashboard View
- Stats bar: Critical count, Urgent count, Blocked count, Total Projects, Completed count
- Top 5 Actions panel — auto-generated based on overdue/critical projects
- Hot Right Now table — projects with packaging deadlines in next 30 days

### 2. Kanban Board
- 4 columns: Critical, Urgent, Blocked, Ready
- Cards show project name, note, goal date
- Click a card to open project detail/edit modal

### 3. All Projects Table
- Search bar (filters by name or note)
- Filter pills: All, Critical, Urgent, Blocked, Completed
- Columns: Project Name, Status, Goal Date, Packaging Due, Tasks, Notes
- Click any row to edit inline

### 4. Timeline View
- Visual Gantt-style bars showing packaging date → goal date per project
- Color coded by status

### 5. Team View
- Projects grouped by owner: Tom, Emma, David, Tori, Unassigned
- Shows what each person owes and action needed

### 6. Quick Update Panel
- Select project from dropdown
- Set: Status, Owner, Tasks completed (e.g. 3/7), Note
- Quick fill chips: Mark Complete, Blocked on .STEP, Missed Deadline, Needs Attention, Ready to Share, On Track
- Log Update button saves to database instantly
- Activity log below shows all updates with timestamp, badge, owner

### 7. Add New Project (IMPORTANT)
- Button in sidebar and dashboard: "+ New Project"
- Modal form with fields:
  - Project Name
  - Status (dropdown)
  - Goal Date
  - Packaging Due Date
  - Owner (dropdown: Tom, Emma, David, Tori, Unassigned)
  - Tasks (e.g. 0/7)
  - Notes
- Saves directly to SQLite database
- Appears immediately in all views

### 8. Insights View
- 6 insight cards with engineering analysis of the pipeline
- Auto-updates based on real data (e.g. "X projects blocked on .STEP files")

---

## Users & Access
- Small internal team (5-6 people)
- NO login required — shared URL, everyone bookmarks it
- Single shared instance, all data visible to all team members

---

## Email Inbox Watcher (IMPORTANT FEATURE)

Connect directly to BOTH the owner's Gmail AND Outlook accounts and automatically parse incoming emails into project updates.

### How it works
- Every 15 minutes the app polls both inboxes for new emails:
  - **Gmail** via Gmail API (OAuth2)
  - **Outlook** via Microsoft Graph API (OAuth2)
- It scans emails from known team members: Tom, Emma, David, Tori (configurable list of email addresses)
- It uses AI text parsing to extract:
  - Which project the email is about (fuzzy match against project names in database)
  - Any status update mentioned (e.g. "parts are ready", "waiting on files", "done", "shipped")
  - Key notes or action items mentioned
- Matched updates are auto-logged to the activity log with:
  - Source: "📧 Gmail" or "📧 Outlook" so you know where it came from
  - Sender name as owner
  - Extracted note
  - Timestamp
  - Original email subject line
- Unmatched or ambiguous emails go into a **Review Queue** in the dashboard — a simple list where the owner can quickly confirm or dismiss suggested matches with one click
- A small "📧 Emails" badge in the sidebar shows how many unreviewed email updates are waiting
- Duplicate detection — if the same email thread appears in both inboxes it only logs once

### Dashboard Email View
- New sidebar item: "📧 Emails"
- Shows recent parsed emails with: sender, subject, source (Gmail/Outlook), matched project, extracted note, confirm/dismiss buttons
- Green = auto-matched confidently, Yellow = needs review
- One click to confirm logs it permanently to the activity log

### Setup Requirements
**Gmail:**
- Gmail API credentials (OAuth2) — Claude Code will walk through setup
- Environment variables: GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN

**Outlook:**
- Microsoft Azure App Registration (OAuth2) — Claude Code will walk through setup
- Environment variables: OUTLOOK_CLIENT_ID, OUTLOOK_CLIENT_SECRET, OUTLOOK_REFRESH_TOKEN, OUTLOOK_TENANT_ID

- Configurable list of trusted sender email addresses in a settings file

---

## Weekly Email Report
- Runs every Monday at 7:00 AM
- Sends to: [ADD YOUR EMAIL HERE]
- Subject: "Beast Broadheads — Weekly Priority Report"
- Contents:
  - Top 10 highest priority tasks that need action this week
  - Ranked by: overdue first, then by packaging deadline proximity
  - Each item shows: project name, status badge, packaging due, goal date, owner, latest update note
  - Clean HTML email matching the dashboard's dark aesthetic
- Use node-cron for scheduling
- Use Nodemailer with Gmail App Password for sending

---

## Database Schema (SQLite)

### projects table
```sql
CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  status TEXT DEFAULT 'upcoming',
  goal_date TEXT,
  packaging_date TEXT,
  owner TEXT DEFAULT 'Unassigned',
  tasks TEXT DEFAULT '0/7',
  notes TEXT,
  completed_date TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### updates table
```sql
CREATE TABLE updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES projects(id),
  project_name TEXT,
  status TEXT,
  owner TEXT,
  tasks TEXT,
  note TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## API Routes Needed
- GET /api/projects — all projects
- POST /api/projects — create new project
- PUT /api/projects/:id — update project
- DELETE /api/projects/:id — delete project
- GET /api/updates — all activity log entries
- POST /api/updates — log a new update
- GET /api/stats — dashboard counts

---

## Deployment
- Include a Procfile for Railway
- Include a railway.json config
- Environment variables needed:
  - EMAIL_USER (Gmail address)
  - EMAIL_PASS (Gmail App Password)
  - EMAIL_TO (recipient address)
  - PORT (Railway sets this automatically)
- README with exact deploy steps for Railway.app

---

## Seed Data
Load the attached `beast_broadheads_seed.json` file on first run if the database is empty. This contains all 38 existing projects with correct statuses, dates, and notes.

---

## Final Notes
- Make it fast — no heavy frameworks
- Make it beautiful — match the HTML reference exactly
- Make it simple — a non-technical founder should be able to use it daily with zero friction
- This will grow — keep the code clean and modular so features can be added later
