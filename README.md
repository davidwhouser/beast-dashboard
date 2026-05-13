# Beast Broadheads — Command Center

Internal project management dashboard for Beast Broadheads / Bowmar Archery.

---

## Quick Start (Local)

```bash
npm install
node server.js
```

Open http://localhost:3000

The database auto-seeds with all 38 existing projects on first run.

---

## Environment Variables

Copy `.env.example` to `.env` and fill in values:

| Variable | Description |
|---|---|
| `PORT` | Port (Railway sets this automatically) |
| `APP_URL` | Full URL of your deployment (e.g. https://beast.up.railway.app) |
| `EMAIL_USER` | Gmail address for sending weekly report |
| `EMAIL_PASS` | Gmail **App Password** (not your login password) |
| `EMAIL_TO` | Where to send weekly report |
| `GMAIL_CLIENT_ID` | Gmail API OAuth2 client ID |
| `GMAIL_CLIENT_SECRET` | Gmail API OAuth2 client secret |
| `GMAIL_REFRESH_TOKEN` | Gmail refresh token (set after OAuth flow) |
| `OUTLOOK_CLIENT_ID` | Azure app client ID |
| `OUTLOOK_CLIENT_SECRET` | Azure app client secret |
| `OUTLOOK_TENANT_ID` | Azure tenant ID (use `common` for personal) |
| `OUTLOOK_REFRESH_TOKEN` | Outlook refresh token (set after OAuth flow) |

---

## Deploy to Railway

### 1. Create Railway project

1. Go to https://railway.app → New Project → Deploy from GitHub repo
2. Select this repo

### 2. Add a persistent volume

Railway's filesystem is ephemeral. For SQLite persistence:
1. In Railway → your service → Settings → Add Volume
2. Mount path: `/data`
3. Set env var: `DB_PATH=/data/beast.db`

### 3. Set environment variables

In Railway → Variables, add all values from `.env.example`.

### 4. Deploy

Push to main branch. Railway auto-deploys.

---

## Set Up Weekly Email Report

1. Enable 2FA on your Gmail account
2. Go to https://myaccount.google.com/apppasswords
3. Create an App Password for "Mail"
4. Set `EMAIL_PASS` to that 16-character password
5. Set `EMAIL_USER=david@bowmararchery.com`
6. Set `EMAIL_TO=david@bowmararchery.com`

The report runs every **Monday at 7:00 AM Central** automatically.

---

## Set Up Gmail Inbox Watcher

1. Go to https://console.cloud.google.com
2. Create a project → Enable Gmail API
3. Create OAuth 2.0 credentials (Web Application)
4. Set authorized redirect URI: `https://your-app.railway.app/api/auth/gmail/callback`
5. Copy Client ID + Client Secret into Railway env vars
6. Visit `https://your-app.railway.app/api/auth/gmail` to authorize
7. Tokens are saved automatically

---

## Set Up Outlook Inbox Watcher

1. Go to https://portal.azure.com → Azure Active Directory → App Registrations
2. New registration — set redirect URI to `https://your-app.railway.app/api/auth/outlook/callback`
3. Add API permission: `Mail.Read` (Delegated) + `offline_access`
4. Create a client secret under Certificates & secrets
5. Copy Client ID, Client Secret, Tenant ID into Railway env vars
6. Visit `https://your-app.railway.app/api/auth/outlook` to authorize

---

## Team Email Configuration

Edit `settings.json` to add team member email addresses:

```json
{
  "team_emails": {
    "Tom": ["tom@bowmararchery.com"],
    "Emma": ["emma@bowmararchery.com"],
    "David": ["david@bowmararchery.com", "david@houserdraftingdesign.com"],
    "Tori": ["tori@bowmararchery.com"]
  }
}
```

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Cmd/Ctrl + N` | New Project |
| `Escape` | Close modal |
