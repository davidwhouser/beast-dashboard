const nodemailer = require('nodemailer');
const db = require('../db');

function formatDate(d) {
  if (!d) return '—';
  return new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const diff = new Date(dateStr + 'T00:00:00') - new Date();
  return Math.round(diff / (1000 * 60 * 60 * 24));
}

function statusColor(status) {
  const map = {
    critical: '#e84444',
    urgent: '#e8621a',
    blocked: '#9b4ae8',
    upcoming: '#e8b84a',
    ready: '#4a9ee8',
    done: '#4ae89a',
  };
  return map[status] || '#999';
}

function statusBg(status) {
  const map = {
    critical: 'rgba(232,68,68,0.15)',
    urgent: 'rgba(232,98,26,0.15)',
    blocked: 'rgba(155,74,232,0.15)',
    upcoming: 'rgba(232,184,74,0.15)',
    ready: 'rgba(74,158,232,0.15)',
    done: 'rgba(74,232,154,0.15)',
  };
  return map[status] || 'rgba(255,255,255,0.05)';
}

function getPriorityProjects() {
  const all = db.prepare(`
    SELECT * FROM projects
    WHERE status NOT IN ('done')
    ORDER BY
      CASE status WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 WHEN 'blocked' THEN 3 WHEN 'upcoming' THEN 4 WHEN 'ready' THEN 5 ELSE 6 END,
      goal_date ASC NULLS LAST,
      packaging_date ASC NULLS LAST
  `).all();
  return all.slice(0, 10);
}

function buildEmailHtml(projects) {
  const now = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  const rows = projects.map((p, i) => {
    const goalDays = daysUntil(p.goal_date);
    const packDays = daysUntil(p.packaging_date);
    const overdue = goalDays !== null && goalDays < 0;
    const rowBg = i % 2 === 0 ? '#111111' : '#0e0e0e';

    let urgencyLabel = '';
    let urgencyColor = '';
    if (overdue) { urgencyLabel = '⚠️ OVERDUE'; urgencyColor = '#e84444'; }
    else if (packDays !== null && packDays <= 7) { urgencyLabel = `PKG: ${packDays}d`; urgencyColor = '#e8621a'; }
    else if (goalDays !== null && goalDays <= 14) { urgencyLabel = `${goalDays}d left`; urgencyColor = '#e8b84a'; }

    const latestUpdate = db.prepare(`
      SELECT note FROM updates WHERE project_name = ? ORDER BY created_at DESC LIMIT 1
    `).get(p.name);

    return `
    <tr style="background:${rowBg}">
      <td style="padding:14px 16px;border-bottom:1px solid #1f1f1f;width:28px;font-family:'Courier New',monospace;font-size:13px;color:#555;font-weight:700">${String(i+1).padStart(2,'0')}</td>
      <td style="padding:14px 16px;border-bottom:1px solid #1f1f1f">
        <div style="font-weight:600;font-size:14px;color:#f0ede8;margin-bottom:3px">${p.name}</div>
        ${latestUpdate ? `<div style="font-size:11px;color:#666;line-height:1.4">${latestUpdate.note}</div>` : ''}
      </td>
      <td style="padding:14px 16px;border-bottom:1px solid #1f1f1f;white-space:nowrap">
        <span style="display:inline-block;background:${statusBg(p.status)};color:${statusColor(p.status)};border:1px solid ${statusColor(p.status)}44;border-radius:20px;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;padding:3px 9px">${p.status}</span>
      </td>
      <td style="padding:14px 16px;border-bottom:1px solid #1f1f1f;font-family:'Courier New',monospace;font-size:12px;color:${overdue ? '#e84444' : '#999'};white-space:nowrap">${formatDate(p.goal_date)}${overdue ? ' ⚠️' : ''}</td>
      <td style="padding:14px 16px;border-bottom:1px solid #1f1f1f;font-family:'Courier New',monospace;font-size:12px;color:#999;white-space:nowrap">${formatDate(p.packaging_date)}</td>
      <td style="padding:14px 16px;border-bottom:1px solid #1f1f1f;font-size:12px;color:#999">${p.owner || 'Unassigned'}</td>
      <td style="padding:14px 16px;border-bottom:1px solid #1f1f1f;white-space:nowrap">
        ${urgencyLabel ? `<span style="font-size:11px;font-weight:700;color:${urgencyColor}">${urgencyLabel}</span>` : '<span style="color:#333;font-size:11px">—</span>'}
      </td>
    </tr>`;
  }).join('');

  const stats = db.prepare(`
    SELECT
      SUM(CASE WHEN status='critical' THEN 1 ELSE 0 END) as critical,
      SUM(CASE WHEN status='urgent' THEN 1 ELSE 0 END) as urgent,
      SUM(CASE WHEN status='blocked' THEN 1 ELSE 0 END) as blocked,
      SUM(CASE WHEN status='done' THEN 1 ELSE 0 END) as done,
      COUNT(*) as total
    FROM projects
  `).get();

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Beast Broadheads — Weekly Priority Report</title>
</head>
<body style="margin:0;padding:0;background:#080808;font-family:'Helvetica Neue',Arial,sans-serif;color:#f0ede8">
<div style="max-width:780px;margin:0 auto;padding:32px 20px">

  <!-- HEADER -->
  <div style="display:flex;align-items:center;gap:16px;margin-bottom:32px;padding-bottom:24px;border-bottom:1px solid #1f1f1f">
    <div style="width:42px;height:42px;background:#e8621a;clip-path:polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%);display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0">🏹</div>
    <div>
      <div style="font-size:22px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#f0ede8">Beast Broadheads</div>
      <div style="font-size:11px;color:#555;letter-spacing:2px;text-transform:uppercase;margin-top:2px">Weekly Priority Report · ${now}</div>
    </div>
  </div>

  <!-- STATS ROW -->
  <table style="width:100%;border-collapse:separate;border-spacing:8px;margin-bottom:28px">
    <tr>
      <td style="background:#111;border-radius:8px;padding:16px;text-align:center;border-top:2px solid #e84444">
        <div style="font-size:36px;font-weight:900;color:#e84444;line-height:1">${stats.critical}</div>
        <div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#555;margin-top:4px">Critical</div>
      </td>
      <td style="background:#111;border-radius:8px;padding:16px;text-align:center;border-top:2px solid #e8621a">
        <div style="font-size:36px;font-weight:900;color:#e8621a;line-height:1">${stats.urgent}</div>
        <div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#555;margin-top:4px">Urgent</div>
      </td>
      <td style="background:#111;border-radius:8px;padding:16px;text-align:center;border-top:2px solid #9b4ae8">
        <div style="font-size:36px;font-weight:900;color:#9b4ae8;line-height:1">${stats.blocked}</div>
        <div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#555;margin-top:4px">Blocked</div>
      </td>
      <td style="background:#111;border-radius:8px;padding:16px;text-align:center;border-top:2px solid #4a9ee8">
        <div style="font-size:36px;font-weight:900;color:#4a9ee8;line-height:1">${stats.total}</div>
        <div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#555;margin-top:4px">Total</div>
      </td>
      <td style="background:#111;border-radius:8px;padding:16px;text-align:center;border-top:2px solid #4ae89a">
        <div style="font-size:36px;font-weight:900;color:#4ae89a;line-height:1">${stats.done}</div>
        <div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#555;margin-top:4px">Done</div>
      </td>
    </tr>
  </table>

  <!-- TABLE TITLE -->
  <div style="margin-bottom:14px;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#e8621a">⚡ Top Priority Actions This Week</div>

  <!-- PROJECTS TABLE -->
  <table style="width:100%;border-collapse:collapse;background:#0a0a0a;border-radius:10px;overflow:hidden;border:1px solid #1f1f1f">
    <thead>
      <tr style="background:#0d0d0d">
        <th style="padding:10px 16px;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#444;font-weight:600;text-align:left">#</th>
        <th style="padding:10px 16px;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#444;font-weight:600;text-align:left">Project</th>
        <th style="padding:10px 16px;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#444;font-weight:600;text-align:left">Status</th>
        <th style="padding:10px 16px;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#444;font-weight:600;text-align:left">Goal</th>
        <th style="padding:10px 16px;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#444;font-weight:600;text-align:left">Pkg Due</th>
        <th style="padding:10px 16px;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#444;font-weight:600;text-align:left">Owner</th>
        <th style="padding:10px 16px;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#444;font-weight:600;text-align:left">Alert</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <!-- FOOTER -->
  <div style="margin-top:28px;padding-top:20px;border-top:1px solid #1a1a1a;font-size:11px;color:#333;text-align:center">
    Beast Broadheads Command Center · Automated weekly report · <a href="${process.env.APP_URL || 'http://localhost:3000'}" style="color:#e8621a;text-decoration:none">Open Dashboard</a>
  </div>
</div>
</body>
</html>`;
}

async function sendWeeklyReport() {
  const emailUser = process.env.EMAIL_USER || 'david@bowmararchery.com';
  const emailTo = process.env.EMAIL_TO || emailUser;
  const emailPass = process.env.EMAIL_PASS;

  if (!emailPass) {
    console.warn('[weekly] EMAIL_PASS not set — skipping send');
    return;
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: emailUser, pass: emailPass },
  });

  const projects = getPriorityProjects();
  const html = buildEmailHtml(projects);

  await transporter.sendMail({
    from: `"Beast Broadheads" <${emailUser}>`,
    to: emailTo,
    subject: 'Beast Broadheads — Weekly Priority Report',
    html,
  });

  console.log(`[weekly] Report sent to ${emailTo}`);
}

module.exports = { sendWeeklyReport };
