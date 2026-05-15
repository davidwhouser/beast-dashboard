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
    critical: '#FF4040',
    urgent:   '#FF7020',
    upcoming: '#FFD040',
    'on-deck':'#40A8FF',
    done:     '#40D880',
  };
  return map[status] || '#999';
}

function statusBg(status) {
  const map = {
    critical: 'rgba(255,64,64,0.15)',
    urgent:   'rgba(255,112,32,0.15)',
    upcoming: 'rgba(255,208,64,0.15)',
    'on-deck':'rgba(64,168,255,0.15)',
    done:     'rgba(64,216,128,0.15)',
  };
  return map[status] || 'rgba(255,255,255,0.05)';
}

function getPriorityProjects() {
  const all = db.prepare(`
    SELECT * FROM projects
    WHERE status NOT IN ('done','on-deck')
    ORDER BY
      CASE status
        WHEN 'critical' THEN 1
        WHEN 'urgent'   THEN 2
        WHEN 'upcoming' THEN 3
        ELSE 4
      END,
      goal_date ASC NULLS LAST,
      packaging_date ASC NULLS LAST
  `).all();
  return all.slice(0, 10);
}

function getRecentEmails() {
  return db.prepare(`
    SELECT * FROM email_inbox
    WHERE created_at >= datetime('now', '-7 days')
    ORDER BY created_at DESC
    LIMIT 20
  `).all();
}

function buildEmailHtml(projects) {
  const now = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  const rows = projects.map((p, i) => {
    const goalDays  = daysUntil(p.goal_date);
    const packDays  = daysUntil(p.packaging_date);
    const overdue   = goalDays !== null && goalDays < 0;
    const rowBg     = i % 2 === 0 ? '#111111' : '#0e0e0e';

    let urgencyLabel = '';
    let urgencyColor = '';
    if (overdue)                                     { urgencyLabel = '⚠️ OVERDUE';        urgencyColor = '#FF4040'; }
    else if (packDays !== null && packDays <= 7)     { urgencyLabel = `PKG: ${packDays}d`;  urgencyColor = '#FF7020'; }
    else if (goalDays !== null && goalDays <= 14)    { urgencyLabel = `${goalDays}d left`;  urgencyColor = '#FFD040'; }

    const latestUpdate = db.prepare(`
      SELECT note FROM updates WHERE project_id = ? OR project_name = ? ORDER BY created_at DESC LIMIT 1
    `).get(p.id, p.name);

    return `
    <tr style="background:${rowBg}">
      <td style="padding:14px 16px;border-bottom:1px solid #1f1f1f;width:28px;font-family:'Courier New',monospace;font-size:13px;color:#555;font-weight:700">${String(i+1).padStart(2,'0')}</td>
      <td style="padding:14px 16px;border-bottom:1px solid #1f1f1f">
        <div style="font-weight:600;font-size:14px;color:#f0ede8;margin-bottom:3px">${p.name}</div>
        ${latestUpdate ? `<div style="font-size:11px;color:#666;line-height:1.4">${latestUpdate.note}</div>` : ''}
      </td>
      <td style="padding:14px 16px;border-bottom:1px solid #1f1f1f;white-space:nowrap">
        <span style="display:inline-block;background:${statusBg(p.status)};color:${statusColor(p.status)};border:1px solid ${statusColor(p.status)}44;border-radius:4px;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;padding:3px 9px">${p.status}</span>
      </td>
      <td style="padding:14px 16px;border-bottom:1px solid #1f1f1f;font-family:'Courier New',monospace;font-size:12px;color:${overdue ? '#FF4040' : '#999'};white-space:nowrap">${formatDate(p.goal_date)}${overdue ? ' ⚠️' : ''}</td>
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
      SUM(CASE WHEN status='urgent'   THEN 1 ELSE 0 END) as urgent,
      SUM(CASE WHEN status='upcoming' THEN 1 ELSE 0 END) as upcoming,
      SUM(CASE WHEN status='on-deck'  THEN 1 ELSE 0 END) as on_deck,
      SUM(CASE WHEN status='done'     THEN 1 ELSE 0 END) as done,
      COUNT(*) as total
    FROM projects
  `).get();

  // Email activity section
  const recentEmails = getRecentEmails();
  let emailSection = '';
  if (recentEmails.length > 0) {
    const emailRows = recentEmails.map(e => {
      const sourceIcon = e.source === 'gmail' ? '📧 Gmail' : '📧 Outlook';
      const sourceColor = e.source === 'gmail' ? '#FF7020' : '#40A8FF';
      const statusDot = e.review_status === 'confirmed'
        ? `<span style="color:#40D880;font-size:10px">✓ CONFIRMED</span>`
        : e.review_status === 'dismissed'
          ? `<span style="color:#555;font-size:10px">DISMISSED</span>`
          : `<span style="color:#FFD040;font-size:10px">PENDING</span>`;

      return `
      <tr>
        <td style="padding:10px 14px;border-bottom:1px solid #1a1a1a;font-size:11px;color:${sourceColor};white-space:nowrap;font-weight:700">${sourceIcon}</td>
        <td style="padding:10px 14px;border-bottom:1px solid #1a1a1a;font-size:12px;color:#ccc">${e.sender_name || e.sender_email || '—'}</td>
        <td style="padding:10px 14px;border-bottom:1px solid #1a1a1a;font-size:12px;color:#f0ede8">${e.subject || '(no subject)'}</td>
        <td style="padding:10px 14px;border-bottom:1px solid #1a1a1a;font-size:11px;color:#666">${e.matched_project_name || '—'}</td>
        <td style="padding:10px 14px;border-bottom:1px solid #1a1a1a">${statusDot}</td>
      </tr>`;
    }).join('');

    const gmailCount   = recentEmails.filter(e => e.source === 'gmail').length;
    const outlookCount = recentEmails.filter(e => e.source === 'outlook').length;
    const confirmedCount = recentEmails.filter(e => e.review_status === 'confirmed').length;

    emailSection = `
  <!-- EMAIL ACTIVITY -->
  <div style="margin-top:32px">
    <div style="margin-bottom:14px;display:flex;align-items:center;justify-content:space-between">
      <div style="font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#40A8FF">📬 This Week's Email Activity</div>
      <div style="font-size:11px;color:#555">
        <span style="color:#FF7020">Gmail: ${gmailCount}</span>
        &nbsp;·&nbsp;
        <span style="color:#40A8FF">Outlook: ${outlookCount}</span>
        &nbsp;·&nbsp;
        <span style="color:#40D880">Confirmed: ${confirmedCount}</span>
      </div>
    </div>
    <table style="width:100%;border-collapse:collapse;background:#0a0a0a;border-radius:8px;overflow:hidden;border:1px solid #1f1f1f">
      <thead>
        <tr style="background:#0d0d0d">
          <th style="padding:8px 14px;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#444;font-weight:600;text-align:left">Source</th>
          <th style="padding:8px 14px;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#444;font-weight:600;text-align:left">From</th>
          <th style="padding:8px 14px;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#444;font-weight:600;text-align:left">Subject</th>
          <th style="padding:8px 14px;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#444;font-weight:600;text-align:left">Project</th>
          <th style="padding:8px 14px;font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#444;font-weight:600;text-align:left">Status</th>
        </tr>
      </thead>
      <tbody>${emailRows}</tbody>
    </table>
  </div>`;
  }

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
  <div style="display:flex;align-items:center;gap:16px;margin-bottom:32px;padding-bottom:24px;border-bottom:2px solid #AAFF1F33">
    <div style="width:10px;height:42px;background:#AAFF1F;border-radius:2px;flex-shrink:0"></div>
    <div>
      <div style="font-size:22px;font-weight:800;letter-spacing:3px;text-transform:uppercase;color:#AAFF1F">Beast Broadheads</div>
      <div style="font-size:11px;color:#555;letter-spacing:2px;text-transform:uppercase;margin-top:2px">Weekly Priority Report · ${now}</div>
    </div>
  </div>

  <!-- STATS ROW -->
  <table style="width:100%;border-collapse:separate;border-spacing:8px;margin-bottom:28px">
    <tr>
      <td style="background:#111;border-radius:4px;padding:16px;text-align:center;border-top:2px solid #FF4040">
        <div style="font-size:32px;font-weight:900;color:#FF4040;line-height:1">${stats.critical}</div>
        <div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#555;margin-top:4px">Critical</div>
      </td>
      <td style="background:#111;border-radius:4px;padding:16px;text-align:center;border-top:2px solid #FF7020">
        <div style="font-size:32px;font-weight:900;color:#FF7020;line-height:1">${stats.urgent}</div>
        <div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#555;margin-top:4px">Urgent</div>
      </td>
      <td style="background:#111;border-radius:4px;padding:16px;text-align:center;border-top:2px solid #FFD040">
        <div style="font-size:32px;font-weight:900;color:#FFD040;line-height:1">${stats.upcoming}</div>
        <div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#555;margin-top:4px">Upcoming</div>
      </td>
      <td style="background:#111;border-radius:4px;padding:16px;text-align:center;border-top:2px solid #40A8FF">
        <div style="font-size:32px;font-weight:900;color:#40A8FF;line-height:1">${stats.on_deck}</div>
        <div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#555;margin-top:4px">On Deck</div>
      </td>
      <td style="background:#111;border-radius:4px;padding:16px;text-align:center;border-top:2px solid #AAFF1F">
        <div style="font-size:32px;font-weight:900;color:#AAFF1F;line-height:1">${stats.total}</div>
        <div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#555;margin-top:4px">Total</div>
      </td>
      <td style="background:#111;border-radius:4px;padding:16px;text-align:center;border-top:2px solid #40D880">
        <div style="font-size:32px;font-weight:900;color:#40D880;line-height:1">${stats.done}</div>
        <div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#555;margin-top:4px">Done</div>
      </td>
    </tr>
  </table>

  <!-- TABLE TITLE -->
  <div style="margin-bottom:14px;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#AAFF1F">⚡ Top Priority Actions This Week</div>

  <!-- PROJECTS TABLE -->
  <table style="width:100%;border-collapse:collapse;background:#0a0a0a;border-radius:4px;overflow:hidden;border:1px solid #1f1f1f">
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

  ${emailSection}

  <!-- FOOTER -->
  <div style="margin-top:28px;padding-top:20px;border-top:1px solid #1a1a1a;font-size:11px;color:#333;text-align:center">
    Beast Broadheads Command Center · Automated weekly report ·
    <a href="${process.env.APP_URL || 'http://localhost:3000'}" style="color:#AAFF1F;text-decoration:none">Open Dashboard</a>
  </div>

</div>
</body>
</html>`;
}

async function sendWeeklyReport() {
  const emailUser = process.env.EMAIL_USER || 'david@bowmararchery.com';
  const emailPass = process.env.EMAIL_PASS;

  // Send to both accounts so you see it in both inboxes
  const emailTo = process.env.EMAIL_TO || `${emailUser}, david@houserdraftingdesign.com`;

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
    subject: `Beast Broadheads — Weekly Priority Report · ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
    html,
  });

  console.log(`[weekly] Report sent to ${emailTo}`);
}

module.exports = { sendWeeklyReport };
