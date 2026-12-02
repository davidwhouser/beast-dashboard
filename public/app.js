/* ─── STATE ──────────────────────────────────────────────────────────────────── */
const state = {
  projects: [],
  updates: [],
  emails: [],
  stats: {},
  dailyFocus: [],
  unfinished: [],
  actionItems: [],
  actionFilter: 'active',
  currentFilter: 'all',
  emailFilter: 'pending',
  activeView: 'dashboard',
  modalProjectId: null,
};

const PKG_STEPS = [
  { key: 'artwork_brief',  label: 'Artwork Brief' },
  { key: 'design_sample',  label: 'Design / Sample' },
  { key: 'approval',       label: 'Approval' },
  { key: 'final_files',    label: 'Final Files / Print-Ready' },
];

const OWNER_COLORS = {
  'Josh Bowmar': '#AAFF1F',
  'Tom Gu': '#e84444',
  'Emma Fish': '#9b4ae8',
  David: '#4a9ee8',
  Tori: '#4ae89a',
  Unassigned: '#555',
};

/* ─── INIT ───────────────────────────────────────────────────────────────────── */
async function init() {
  updateDateDisplay();
  setInterval(updateDateDisplay, 60000);
  await loadAll();
  await loadDailyFocus();
  await loadBig3();
  await loadActionItems();
  await loadScratchTasks();
  await loadDailyChecklist();
  initMorningBrief();
  checkMondayKickoff();
  checkEodDebrief();
  checkFridayReview();
  setInterval(checkEodDebrief, 300000);
  setInterval(checkFridayReview, 300000);
  setInterval(loadAll, 60000);
}

async function loadAll() {
  await Promise.all([loadProjects(), loadUpdates(), loadEmails()]);
  renderAll();
}

async function loadProjects() {
  try {
    const res = await fetch('/api/projects');
    state.projects = await res.json();
  } catch (e) { console.error('loadProjects:', e); }
}

async function loadUpdates() {
  try {
    const res = await fetch('/api/updates?limit=200');
    state.updates = await res.json();
  } catch (e) { console.error('loadUpdates:', e); }
}

async function loadEmails() {
  try {
    const res = await fetch('/api/emails');
    state.emails = await res.json();
  } catch (e) { console.error('loadEmails:', e); }
}

/* ─── ACTION ITEMS ───────────────────────────────────────────────────────────── */
async function loadActionItems() {
  try {
    const res = await fetch('/api/action-items');
    state.actionItems = await res.json();
    renderActionItems();
    updateNavBadges();
    renderActionProjectDropdown();
  } catch(e) { console.error('loadActionItems:', e); }
}

function renderActionProjectDropdown() {
  const sel = document.getElementById('action-project-link');
  if (!sel) return;
  const cur = sel.value;
  sel.innerHTML = `<option value="">No project</option>` +
    state.projects.filter(p => p.status !== 'done').map(p =>
      `<option value="${p.id}" ${String(p.id)===cur?'selected':''}>${esc(p.name)}</option>`
    ).join('');
}

function setActionFilter(filter, el) {
  state.actionFilter = filter;
  document.querySelectorAll('[data-action-filter]').forEach(p => p.classList.remove('active'));
  if (el) el.classList.add('active');
  renderActionItems();
}

function renderActionItems() {
  const container = document.getElementById('action-items-list');
  if (!container) return;

  let items = state.actionItems;
  if (state.actionFilter === 'active') items = items.filter(i => !i.done);
  else if (state.actionFilter === 'done') items = items.filter(i => i.done);
  else if (state.actionFilter === 'high') items = items.filter(i => i.priority === 'high' && !i.done);

  if (items.length === 0) {
    container.innerHTML = `<div class="log-empty"><div class="log-empty-icon">📌</div>${state.actionFilter==='active' ? 'No open action items. You\'re clear.' : 'Nothing here.'}</div>`;
    return;
  }

  const TEAM = ['Josh Bowmar','Tom Gu','Emma Fish','David','Tori','Greg Poole','Mike Johnson','John Boezi','Ben Bogard'];
  const TEAM_EMAILS = {
    'Tori': 'tori@bowmararchery.com',
    // Add more as needed:
    // 'Josh Bowmar': 'josh@bowmararchery.com',
    // 'Tom Gu': 'tom@bowmararchery.com',
  };
  const notifiableTeam = Object.keys(TEAM_EMAILS);

  const renderItem = item => {
    const ago = daysAgo(item.created_at);
    const agoStr = ago === 0 ? 'today' : `${ago}d ago`;
    const isRotting = !item.done && ago >= 30;
    const assignOpts = `<option value="">Unassigned</option>` +
      TEAM.map(n => `<option value="${esc(n)}" ${item.assigned_to === n ? 'selected' : ''}>${esc(n)}</option>`).join('');
    return `
    <div class="action-item-row ${item.done ? 'action-item-done' : ''} ${item.priority === 'high' ? 'action-item-high' : ''} ${isRotting ? 'action-item-rotting' : ''}">
      <button class="action-check ${item.done ? 'checked' : ''}" onclick="toggleActionItem(${item.id}, ${!item.done})">
        ${item.done ? '✓' : '○'}
      </button>
      <div class="action-item-body">
        <div class="action-item-text">${esc(item.text)}</div>
        <div class="action-item-meta">
          ${item.priority === 'high' ? `<span style="color:var(--red);font-weight:700;font-size:9px;letter-spacing:1px">🔴 HIGH</span>` : ''}
          ${isRotting ? `<span class="action-age-badge">⏳ ${ago}d — decide</span>` : ''}
          <select class="action-row-assign" onchange="assignActionItem(${item.id}, this.value)">
            ${assignOpts}
          </select>
          ${item.project_name ? `<span class="action-project-link" onclick="openEditProjectModal(${item.project_id})">↗ ${esc(item.project_name)}</span>` : ''}
          <span>${agoStr}</span>
          ${item.done && item.completed_at ? `<span>· done ${formatDateTime(item.completed_at)}</span>` : ''}
        </div>
      </div>
      <div class="action-row-buttons">
        <button class="action-notify-btn" onclick="toggleNotifyPopover(${item.id})" title="Email a teammate">📧</button>
        <button class="action-delete" onclick="deleteActionItem(${item.id})">×</button>
      </div>
      <!-- Email popover -->
      <div class="action-notify-popover" id="notify-popover-${item.id}" style="display:none">
        <div class="notify-popover-label">Send reminder to</div>
        <select class="notify-to-select" id="notify-to-${item.id}">
          ${notifiableTeam.map(n => `<option value="${esc(n)}" ${item.assigned_to === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}
        </select>
        <textarea class="notify-message" id="notify-msg-${item.id}" rows="3"
          placeholder="Add a note (optional)…">Hey, just flagging this action item for us to collab on:\n\n${esc(item.text)}${item.project_name ? '\n\nProject: ' + esc(item.project_name) : ''}</textarea>
        <div class="notify-actions">
          <button class="btn-secondary" style="font-size:10px;padding:4px 10px" onclick="toggleNotifyPopover(${item.id})">Cancel</button>
          <button class="btn-primary" style="font-size:11px;padding:5px 14px" onclick="sendNotifyEmail(${item.id}, '${esc(item.text).replace(/'/g,"\\'")}')">Send →</button>
        </div>
      </div>
    </div>`;
  };

  // Group by project
  const groups = {};
  const unassigned = [];
  items.forEach(item => {
    if (item.project_name) {
      if (!groups[item.project_name]) groups[item.project_name] = { id: item.project_id, items: [] };
      groups[item.project_name].items.push(item);
    } else {
      unassigned.push(item);
    }
  });

  let html = '';
  if (unassigned.length) {
    if (Object.keys(groups).length) html += `<div class="action-group-header action-group-general">— No Project</div>`;
    html += unassigned.map(renderItem).join('');
  }
  Object.keys(groups).sort().forEach(proj => {
    html += `<div class="action-group-header" onclick="openEditProjectModal(${groups[proj].id})">📁 ${esc(proj)}</div>`;
    html += groups[proj].items.map(renderItem).join('');
  });
  container.innerHTML = html;
}

async function addActionItem() {
  const input      = document.getElementById('action-add-input');
  const priority   = document.getElementById('action-priority')?.value || 'normal';
  const projSel    = document.getElementById('action-project-link');
  const assignSel  = document.getElementById('action-assigned-to');
  const text = input?.value?.trim();
  if (!text) { showToast('Type an action item first', true); return; }

  const project_id   = projSel?.value ? parseInt(projSel.value) : null;
  const project_name = project_id ? state.projects.find(p => p.id === project_id)?.name : null;
  const assigned_to  = assignSel?.value || null;

  try {
    const res = await fetch('/api/action-items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, priority, project_id, project_name, assigned_to }),
    });
    if (!res.ok) throw new Error();
    input.value = '';
    if (projSel)   projSel.value = '';
    if (assignSel) assignSel.value = '';
    showToast('✓ Action item logged');
    await loadActionItems();
  } catch(e) { showToast('Failed to add item', true); }
}

async function toggleActionItem(id, done) {
  await fetch(`/api/action-items/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ done }),
  });
  await loadActionItems();
}

async function deleteActionItem(id) {
  await fetch(`/api/action-items/${id}`, { method: 'DELETE' });
  await loadActionItems();
}

function toggleNotifyPopover(id) {
  // Close any other open popovers first
  document.querySelectorAll('.action-notify-popover').forEach(p => {
    if (p.id !== `notify-popover-${id}`) p.style.display = 'none';
  });
  const el = document.getElementById(`notify-popover-${id}`);
  if (!el) return;
  el.style.display = el.style.display === 'none' ? '' : 'none';
}

async function sendNotifyEmail(id, itemText) {
  const TEAM_EMAILS = {
    'Tori': 'tori@bowmararchery.com',
  };
  const toSel   = document.getElementById(`notify-to-${id}`);
  const msgEl   = document.getElementById(`notify-msg-${id}`);
  const toName  = toSel?.value;
  const toEmail = TEAM_EMAILS[toName];
  if (!toEmail) { showToast('No email on file for ' + toName, true); return; }

  const sendBtn = toSel?.closest('.action-notify-popover')?.querySelector('.btn-primary');
  if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = 'Sending…'; }

  try {
    const res = await fetch('/api/send-notification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to_email: toEmail,
        to_name: toName,
        subject: `Action Item: ${itemText}`,
        message: msgEl?.value || itemText,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Send failed');
    toggleNotifyPopover(id);
    showToast(`✓ Email sent to ${toName}`);
  } catch(e) {
    showToast(e.message, true);
    if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = 'Send →'; }
  }
}

async function assignActionItem(id, assigned_to) {
  await fetch(`/api/action-items/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ assigned_to: assigned_to || null }),
  });
  await loadActionItems();
}

/* ─── VOICE DICTATION ────────────────────────────────────────────────────────── */
let voiceRecognition = null;
let voiceActive = false;

async function toggleVoiceDictation() {
  const btn   = document.getElementById('action-mic-btn');
  const input = document.getElementById('action-add-input');

  if (voiceActive) {
    voiceRecognition?.stop();
    return;
  }

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    showToast('Mic access denied', true);
    return;
  }

  const chunks = [];
  voiceRecognition = new MediaRecorder(stream);
  voiceActive = true;
  if (btn) { btn.classList.add('mic-active'); btn.textContent = '🔴'; }
  if (input) input.placeholder = 'Recording — tap 🔴 when done…';

  voiceRecognition.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };

  voiceRecognition.onstop = async () => {
    voiceActive = false;
    stream.getTracks().forEach(t => t.stop());
    if (btn) { btn.classList.remove('mic-active'); btn.textContent = '⏳'; btn.disabled = true; }

    try {
      const blob = new Blob(chunks, { type: voiceRecognition.mimeType });
      const ext  = voiceRecognition.mimeType.includes('mp4') ? 'mp4' : 'webm';
      const form = new FormData();
      form.append('audio', blob, `action.${ext}`);
      const res  = await fetch('/api/transcribe', { method: 'POST', body: form });
      const data = await res.json();
      if (data.text) {
        if (input) { input.value = data.text; input.focus(); }
      } else {
        showToast('No speech detected', true);
      }
    } catch {
      showToast('Transcription failed', true);
    } finally {
      if (btn) { btn.textContent = '🎤'; btn.disabled = false; }
      if (input) input.placeholder = 'Type an action item… or hit the mic to dictate';
    }
  };

  voiceRecognition.start();
}

/* ─── WHAT DO I DO RIGHT NOW ────────────────────────────────────────────────── */
let whatNowSkipped = [];

async function getWhatNow(skipCurrent = false) {
  const trigger = document.getElementById('what-now-trigger');
  const card    = document.getElementById('what-now-card');
  const action  = document.getElementById('what-now-action');
  const why     = document.getElementById('what-now-why');
  const project = document.getElementById('what-now-project');
  const urgency = document.getElementById('what-now-urgency');

  if (trigger) { trigger.disabled = true; trigger.textContent = 'Thinking…'; }
  if (card)    card.style.display = 'none';

  try {
    const res  = await fetch('/api/what-now', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skip: whatNowSkipped }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');

    if (action)  action.textContent  = data.action;
    if (why)     why.textContent     = data.why;
    if (project) project.textContent = data.project ? `↗ ${data.project}` : '';
    if (urgency) {
      urgency.textContent  = data.urgency?.toUpperCase() || '';
      urgency.className    = `what-now-urgency urgency-${data.urgency || 'normal'}`;
    }
    if (card)    card.style.display  = '';
    if (trigger) { trigger.style.display = 'none'; }
  } catch(e) {
    showToast(e.message, true);
    if (trigger) { trigger.disabled = false; trigger.innerHTML = '<span class="what-now-bolt">⚡</span> What do I do right now?'; }
  }
}

function whatNowDone() {
  // Log it as an action item completion and get next
  whatNowSkipped = []; // reset skip list — fresh start after completing something
  const action = document.getElementById('what-now-action')?.textContent;
  if (action) showToast('✓ Nice work — finding your next move');
  resetWhatNow();
  getWhatNow();
}

function whatNowSkip() {
  const current = document.getElementById('what-now-action')?.textContent;
  if (current) whatNowSkipped.push(current);
  resetWhatNow();
  getWhatNow();
}

function resetWhatNow() {
  const trigger = document.getElementById('what-now-trigger');
  const card    = document.getElementById('what-now-card');
  if (trigger) { trigger.style.display = ''; trigger.disabled = false; trigger.innerHTML = '<span class="what-now-bolt">⚡</span> What do I do right now?'; }
  if (card)    card.style.display = 'none';
}

/* ─── NOTES ─────────────────────────────────────────────────────────────────── */

// ── BIG 3 ────────────────────────────────────────────────────────────────────
let big3State = [
  { slot: 1, text: '', done: false },
  { slot: 2, text: '', done: false },
  { slot: 3, text: '', done: false }
];

function localDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

async function loadBig3() {
  try {
    const res  = await fetch(`/api/daily-top3?date=${localDate()}`);
    const data = await res.json();
    big3State = data;
    renderBig3();
  } catch(e) {}
}

function renderBig3() {
  big3State.forEach(item => {
    const row   = document.querySelector(`.big3-item[data-slot="${item.slot}"]`);
    if (!row) return;
    const input = row.querySelector('.big3-input');
    const btn   = row.querySelector('.big3-check');
    input.value = item.text || '';
    row.classList.toggle('big3-done', !!item.done);
    btn.textContent = item.done ? '✓' : '○';
  });
  const allDone = big3State.every(i => i.text && i.done);
  const won = document.getElementById('big3-won');
  if (won) won.style.display = allDone ? '' : 'none';
}

const big3Timers = {};

function debounceBig3(slot, text) {
  clearTimeout(big3Timers[slot]);
  big3Timers[slot] = setTimeout(() => saveBig3(slot, text), 600);
}

async function saveBig3(slot, text) {
  clearTimeout(big3Timers[slot]);
  const item = big3State.find(i => i.slot === slot);
  if (item) item.text = text;
  try {
    await fetch(`/api/daily-top3/${slot}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, date: localDate() })
    });
  } catch(e) {}
}

async function toggleBig3(slot) {
  const item = big3State.find(i => i.slot === slot);
  if (!item || !item.text) return;
  item.done = !item.done;
  await fetch(`/api/daily-top3/${slot}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ done: item.done, date: localDate() })
  });
  renderBig3();
}

async function resetBig3() {
  await fetch(`/api/daily-top3?date=${localDate()}`, { method: 'DELETE' });
  big3State = [
    { slot: 1, text: '', done: false },
    { slot: 2, text: '', done: false },
    { slot: 3, text: '', done: false }
  ];
  renderBig3();
}

async function undoneOnFocus(slot) {
  const item = big3State.find(i => i.slot === slot);
  if (!item || !item.done) return;
  item.done = false;
  await fetch(`/api/daily-top3/${slot}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ done: false, date: localDate() })
  });
  renderBig3();
}

async function suggestBig3() {
  const btn = document.getElementById('big3-suggest-btn');
  btn.textContent = '⏳ Thinking…';
  btn.disabled = true;
  try {
    const res  = await fetch('/api/daily-top3/suggest', { method: 'POST' });
    const data = await res.json();
    if (data.items) {
      for (let i = 0; i < 3; i++) {
        const text = data.items[i] || '';
        const item = big3State.find(s => s.slot === i + 1);
        if (item) item.text = text;
        await fetch(`/api/daily-top3/${i + 1}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, done: false, date: localDate() })
        });
      }
      renderBig3();
    }
  } catch(e) {
    showToast('Could not suggest — try again');
  }
  btn.textContent = '⚡ Ask Claude';
  btn.disabled = false;
}

// ── VOICE CAPTURE ──────────────────────────────────────────────────────────
let vcRec = null;
let vcActive = false;
let vcHistory = [];

function initVoiceCapture() {
  renderVcHistory();
}

async function toggleVoiceCapture() {
  const btn    = document.getElementById('vc-mic-btn');
  const status = document.getElementById('vc-status');

  if (vcActive) {
    vcRec?.stop();
    return;
  }

  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch(e) { status.textContent = 'Mic access denied'; return; }

  vcRec = new MediaRecorder(stream);
  const chunks = [];
  vcActive = true;
  btn.classList.add('vc-recording');
  status.textContent = 'Recording… tap to stop';

  vcRec.ondataavailable = e => chunks.push(e.data);
  vcRec.onstop = async () => {
    vcActive = false;
    stream.getTracks().forEach(t => t.stop());
    btn.classList.remove('vc-recording');
    status.textContent = 'Transcribing…';

    const blob = new Blob(chunks, { type: vcRec.mimeType });
    const ext  = vcRec.mimeType.includes('mp4') ? 'mp4' : 'webm';
    const form = new FormData();
    form.append('audio', blob, `capture.${ext}`);
    try {
      const res  = await fetch('/api/transcribe', { method: 'POST', body: form });
      const data = await res.json();
      if (data.text) {
        document.getElementById('vc-transcript-text').value = data.text;
        document.getElementById('vc-transcript-section').style.display = '';
        status.textContent = 'Tap to record';
      } else {
        status.textContent = 'Could not transcribe — try again';
      }
    } catch(e) {
      status.textContent = 'Transcription failed';
    }
  };
  vcRec.start();
}

async function processVoiceCapture() {
  const text = document.getElementById('vc-transcript-text').value.trim();
  if (!text) return;
  const btn = document.getElementById('vc-send-btn');
  btn.textContent = 'Routing…';
  btn.disabled = true;

  try {
    const res  = await fetch('/api/advisor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: `Voice capture — route this for me: ${text}` })
    });
    const data = await res.json();
    const reply = data.reply || data.message || 'Filed.';

    document.getElementById('vc-transcript-section').style.display = 'none';
    document.getElementById('vc-result-body').innerHTML = `<div class="vc-result-text">${esc(reply)}</div>`;
    document.getElementById('vc-result-section').style.display = '';

    vcHistory.unshift({ text, reply, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
    renderVcHistory();

    // Refresh checklist in case advisor added items
    loadDailyChecklist();
  } catch(e) {
    btn.textContent = 'Route with Claude →';
    btn.disabled = false;
    showToast('Routing failed — try again');
  }
}

function clearVoiceCapture() {
  document.getElementById('vc-transcript-text').value = '';
  document.getElementById('vc-transcript-section').style.display = 'none';
  document.getElementById('vc-result-section').style.display = 'none';
  document.getElementById('vc-send-btn').textContent = 'Route with Claude →';
  document.getElementById('vc-send-btn').disabled = false;
  document.getElementById('vc-status').textContent = 'Tap to record';
}

function renderVcHistory() {
  const el = document.getElementById('vc-history-list');
  if (!el) return;
  if (!vcHistory.length) {
    el.innerHTML = '<div class="vc-history-empty">No captures yet this session</div>';
    return;
  }
  el.innerHTML = vcHistory.slice(0, 5).map(h => `
    <div class="vc-history-item">
      <div class="vc-history-time">${h.time}</div>
      <div class="vc-history-text">${esc(h.text.slice(0, 120))}${h.text.length > 120 ? '…' : ''}</div>
      <div class="vc-history-result">${esc(h.reply.slice(0, 100))}${h.reply.length > 100 ? '…' : ''}</div>
    </div>
  `).join('');
}

// ── NOTES (legacy — kept for API compatibility) ─────────────────────────────
let allNotes = [];
let activeNoteId = null;
let notesFilter = 'all';
let noteSaveTimer = null;

async function loadNotes() {
  const res = await fetch('/api/notes');
  allNotes = await res.json();
  await populateNoteProjectSelect();
  renderNotesList();
}

async function populateNoteProjectSelect() {
  const sel = document.getElementById('note-project-select');
  const projects = await fetch('/api/projects').then(r => r.json());
  sel.innerHTML = '<option value="">— General (no project) —</option>' +
    projects.map(p => `<option value="${p.id}" data-name="${esc(p.name)}">${esc(p.name)}</option>`).join('');
}

function renderNotesList() {
  const container = document.getElementById('notes-list');
  let filtered = allNotes;
  if (notesFilter === 'general') filtered = allNotes.filter(n => !n.project_id);
  if (notesFilter === 'project') filtered = allNotes.filter(n => n.project_id);

  if (!filtered.length) {
    container.innerHTML = '<div class="notes-list-empty">No notes yet.</div>';
    return;
  }

  const noteItem = n => {
    const date = n.updated_at ? n.updated_at.slice(0, 10) : '';
    return `<div class="note-list-item${activeNoteId === n.id ? ' active' : ''}" onclick="openNote(${n.id})">
      <div class="note-list-title">${esc(n.title)}</div>
      <div class="note-list-meta"><span>${date}</span></div>
    </div>`;
  };

  if (notesFilter === 'general') {
    container.innerHTML = filtered.map(noteItem).join('');
    return;
  }

  // Group by project for All and By Project views
  const groups = {};
  const general = [];
  filtered.forEach(n => {
    if (n.project_id) {
      const key = n.project_name || `Project ${n.project_id}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(n);
    } else {
      general.push(n);
    }
  });

  let html = '';
  Object.keys(groups).sort().forEach(proj => {
    html += `<div class="notes-group-header">📁 ${esc(proj)}</div>`;
    html += groups[proj].map(noteItem).join('');
  });
  if (general.length && notesFilter !== 'project') {
    html += `<div class="notes-group-header">— General</div>`;
    html += general.map(noteItem).join('');
  }
  container.innerHTML = html;
}

function filterNotes(filter, btn) {
  notesFilter = filter;
  document.querySelectorAll('.notes-filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderNotesList();
}

function titleFromBody(body) {
  const first = (body || '').trim().split('\n')[0].trim();
  return first.slice(0, 60) || 'Untitled';
}

function openNote(id) {
  const note = allNotes.find(n => n.id === id);
  if (!note) return;
  activeNoteId = id;
  renderNotesList();

  document.getElementById('notes-editor-empty').style.display = 'none';
  document.getElementById('notes-editor-active').style.display = 'flex';

  document.getElementById('note-body-input').value = note.body || '';
  const sel = document.getElementById('note-project-select');
  sel.value = note.project_id || '';
  document.getElementById('note-save-status').textContent = '';
  document.getElementById('note-body-input').focus();
}

async function newNote() {
  const res = await fetch('/api/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Untitled' }) });
  const note = await res.json();
  allNotes.unshift(note);
  renderNotesList();
  openNote(note.id);
}

function noteChanged() {
  document.getElementById('note-save-status').textContent = 'Unsaved changes';
  clearTimeout(noteSaveTimer);
  noteSaveTimer = setTimeout(() => saveCurrentNote(true), 2000);
}

async function saveCurrentNote(auto = false) {
  if (!activeNoteId) return;
  clearTimeout(noteSaveTimer);
  const body = document.getElementById('note-body-input').value;
  const title = titleFromBody(body);
  const sel = document.getElementById('note-project-select');
  const project_id = sel.value || null;
  const project_name = project_id ? sel.options[sel.selectedIndex].dataset.name : null;

  const btn = document.getElementById('note-save-btn');
  if (btn) btn.disabled = true;
  const updated = await fetch(`/api/notes/${activeNoteId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, body, project_id, project_name })
  }).then(r => r.json());

  const idx = allNotes.findIndex(n => n.id === activeNoteId);
  if (idx !== -1) allNotes[idx] = updated;

  if (!auto) {
    // Manual save: close editor and return to list so note is visible
    activeNoteId = null;
    document.getElementById('notes-editor-empty').style.display = '';
    document.getElementById('notes-editor-active').style.display = 'none';
  } else {
    if (document.getElementById('note-save-status'))
      document.getElementById('note-save-status').textContent = 'Saved';
    setTimeout(() => {
      const el = document.getElementById('note-save-status');
      if (el && el.textContent === 'Saved') el.textContent = '';
    }, 2000);
  }

  renderNotesList();
  if (btn) btn.disabled = false;
}

let noteMicRec = null;
let noteMicActive = false;

async function toggleNoteMic() {
  const btn  = document.getElementById('note-mic-btn');
  const area = document.getElementById('note-body-input');
  if (noteMicActive) { noteMicRec?.stop(); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { showToast('Mic access denied', true); return; }
  const chunks = [];
  noteMicRec = new MediaRecorder(stream);
  noteMicActive = true;
  if (btn) { btn.classList.add('mic-active'); btn.textContent = '🔴'; }
  noteMicRec.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
  noteMicRec.onstop = async () => {
    noteMicActive = false;
    stream.getTracks().forEach(t => t.stop());
    if (btn) { btn.textContent = '⏳'; btn.disabled = true; }
    try {
      const blob = new Blob(chunks, { type: noteMicRec.mimeType });
      const ext  = noteMicRec.mimeType.includes('mp4') ? 'mp4' : 'webm';
      const form = new FormData();
      form.append('audio', blob, `note.${ext}`);
      const res  = await fetch('/api/transcribe', { method: 'POST', body: form });
      const data = await res.json();
      if (data.text) {
        const existing = area.value.trim();
        area.value = existing ? existing + '\n' + data.text : data.text;
        noteChanged();
      } else { showToast('No speech detected', true); }
    } catch { showToast('Transcription failed', true); }
    finally { if (btn) { btn.textContent = '🎤'; btn.disabled = false; btn.classList.remove('mic-active'); } }
  };
  noteMicRec.start();
}

async function deleteCurrentNote() {
  if (!activeNoteId) return;
  if (!confirm('Delete this note?')) return;
  await fetch(`/api/notes/${activeNoteId}`, { method: 'DELETE' });
  allNotes = allNotes.filter(n => n.id !== activeNoteId);
  activeNoteId = null;
  renderNotesList();
  document.getElementById('notes-editor-empty').style.display = '';
  document.getElementById('notes-editor-active').style.display = 'none';
}

// ─── MODAL PROJECT NOTES ────────────────────────────────────────────────────

let modalProjectNotes = [];
let activeModalNoteId = null;
let modalNoteSaveTimer = null;

async function loadModalProjectNotes() {
  const projectId = state.modalProjectId;
  if (!projectId) return;
  const res = await fetch(`/api/notes?project_id=${projectId}`);
  modalProjectNotes = await res.json();
  renderModalProjectNotes();
}

function renderModalProjectNotes() {
  const list   = document.getElementById('modal-project-notes-list');
  const editor = document.getElementById('modal-note-editor');
  if (!list) return;

  if (activeModalNoteId) {
    list.style.display = 'none';
    if (editor) editor.style.display = 'flex';
    return;
  }

  list.style.display = '';
  if (editor) editor.style.display = 'none';

  if (!modalProjectNotes.length) {
    list.innerHTML = '<div class="modal-notes-empty">No notes yet for this project. Add one above.</div>';
    return;
  }

  list.innerHTML = modalProjectNotes.map(n => {
    const date    = n.updated_at ? n.updated_at.slice(0, 10) : '';
    const preview = (n.body || '').slice(0, 80).replace(/\n/g, ' ');
    return `<div class="modal-project-note-item" onclick="openModalNote(${n.id})">
      <div class="modal-project-note-title">${esc(n.title)}</div>
      ${preview ? `<div class="modal-project-note-preview">${esc(preview)}</div>` : ''}
      <div class="modal-project-note-date">${date}</div>
    </div>`;
  }).join('');
}

function openModalNote(id) {
  const note = modalProjectNotes.find(n => n.id === id);
  if (!note) return;
  activeModalNoteId = id;
  document.getElementById('modal-note-body').value = note.body || '';
  document.getElementById('modal-note-save-status').textContent = '';
  renderModalProjectNotes();
  setTimeout(() => document.getElementById('modal-note-body')?.focus(), 50);
}

async function newModalProjectNote() {
  const projectId   = state.modalProjectId;
  const projectName = state.modalProjectName || '';
  const res  = await fetch('/api/notes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Untitled', project_id: projectId, project_name: projectName })
  });
  const note = await res.json();
  modalProjectNotes.unshift(note);
  allNotes.unshift(note);
  openModalNote(note.id);
}

function modalNoteChanged() {
  document.getElementById('modal-note-save-status').textContent = 'Unsaved';
  clearTimeout(modalNoteSaveTimer);
  modalNoteSaveTimer = setTimeout(() => saveModalNote(true), 2000);
}

async function saveModalNote(auto = false) {
  if (!activeModalNoteId) return;
  clearTimeout(modalNoteSaveTimer);
  const body  = document.getElementById('modal-note-body').value;
  const title = titleFromBody(body);
  const btn   = document.getElementById('modal-note-save-btn');
  if (btn) btn.disabled = true;

  const updated = await fetch(`/api/notes/${activeModalNoteId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, body })
  }).then(r => r.json());

  const mIdx = modalProjectNotes.findIndex(n => n.id === activeModalNoteId);
  if (mIdx !== -1) modalProjectNotes[mIdx] = updated;
  const aIdx = allNotes.findIndex(n => n.id === activeModalNoteId);
  if (aIdx !== -1) allNotes[aIdx] = updated;

  if (btn) btn.disabled = false;

  if (!auto) {
    // Manual save: close editor and return to list
    activeModalNoteId = null;
    renderModalProjectNotes();
  } else {
    document.getElementById('modal-note-save-status').textContent = 'Saved';
    setTimeout(() => {
      const el = document.getElementById('modal-note-save-status');
      if (el && el.textContent === 'Saved') el.textContent = '';
    }, 2000);
  }
}

function closeModalNoteEditor() {
  activeModalNoteId = null;
  renderModalProjectNotes();
}

let modalNoteMicRec = null;
let modalNoteMicActive = false;

async function toggleModalNoteMic() {
  const btn  = document.getElementById('modal-note-mic-btn');
  const area = document.getElementById('modal-note-body');
  if (modalNoteMicActive) { modalNoteMicRec?.stop(); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { showToast('Mic access denied', true); return; }
  const chunks = [];
  modalNoteMicRec = new MediaRecorder(stream);
  modalNoteMicActive = true;
  if (btn) { btn.classList.add('mic-active'); btn.textContent = '🔴'; }
  modalNoteMicRec.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
  modalNoteMicRec.onstop = async () => {
    modalNoteMicActive = false;
    stream.getTracks().forEach(t => t.stop());
    if (btn) { btn.textContent = '⏳'; btn.disabled = true; }
    try {
      const blob = new Blob(chunks, { type: modalNoteMicRec.mimeType });
      const ext  = modalNoteMicRec.mimeType.includes('mp4') ? 'mp4' : 'webm';
      const form = new FormData();
      form.append('audio', blob, `note.${ext}`);
      const res  = await fetch('/api/transcribe', { method: 'POST', body: form });
      const data = await res.json();
      if (data.text) {
        const existing = area.value.trim();
        area.value = existing ? existing + '\n' + data.text : data.text;
        modalNoteChanged();
      } else { showToast('No speech detected', true); }
    } catch { showToast('Transcription failed', true); }
    finally { if (btn) { btn.textContent = '🎤'; btn.disabled = false; btn.classList.remove('mic-active'); } }
  };
  modalNoteMicRec.start();
}

/* ─── EXECUTIVE ADVISOR ─────────────────────────────────────────────────────── */
let advisorHistory = [];

// ─── ADVISOR DOCUMENTS ───────────────────────────────────────────────────────

let advisorDocs = [];

async function loadAdvisorDocs() {
  const res = await fetch('/api/advisor-documents');
  advisorDocs = await res.json();
  renderAdvisorDocs();
}

function renderAdvisorDocs() {
  const list = document.getElementById('advisor-docs-list');
  if (!list) return;
  if (!advisorDocs.length) {
    list.innerHTML = '<div class="advisor-docs-empty">No documents yet. Upload a PDF, DOCX, or TXT.</div>';
    return;
  }
  list.innerHTML = advisorDocs.map(d => {
    const kb = d.file_size ? (d.file_size / 1024).toFixed(0) + ' KB' : '';
    return `<div class="advisor-doc-item">
      <span class="advisor-doc-name" title="${esc(d.filename)}">📄 ${esc(d.filename)}</span>
      ${kb ? `<span class="advisor-doc-size">${kb}</span>` : ''}
      <button class="advisor-doc-del" onclick="deleteAdvisorDoc(${d.id})" title="Remove">✕</button>
    </div>`;
  }).join('');
  const btn = document.getElementById('advisor-docs-btn');
  if (btn) btn.classList.toggle('active', advisorDocs.length > 0);
}

function toggleAdvisorDocs() {
  const tray = document.getElementById('advisor-docs-tray');
  const btn  = document.getElementById('advisor-docs-btn');
  const open = tray.style.display === 'none' || !tray.style.display;
  tray.style.display = open ? '' : 'none';
  if (btn) btn.classList.toggle('active', open);
}

async function uploadAdvisorDoc(input) {
  const file = input.files[0];
  if (!file) return;
  const btn = document.querySelector('.advisor-upload-btn');
  if (btn) btn.textContent = 'Uploading…';

  try {
    const form = new FormData();
    form.append('file', file);
    const res  = await fetch('/api/advisor-documents', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) { showToast(data.error || 'Upload failed', true); return; }
    advisorDocs.unshift(data);
    renderAdvisorDocs();
    showToast(`${file.name} loaded — advisor can now reference it`);
  } catch {
    showToast('Upload failed', true);
  } finally {
    if (btn) btn.textContent = '+ Upload';
    input.value = '';
  }
}

async function deleteAdvisorDoc(id) {
  await fetch(`/api/advisor-documents/${id}`, { method: 'DELETE' });
  advisorDocs = advisorDocs.filter(d => d.id !== id);
  renderAdvisorDocs();
}

function openAdvisor() {
  document.getElementById('advisor-overlay').classList.add('open');
  loadAdvisorDocs();
  document.getElementById('advisor-input').focus();
}

function closeAdvisor(e) {
  if (e && e.target !== document.getElementById('advisor-overlay')) return;
  document.getElementById('advisor-overlay').classList.remove('open');
}

function advisorKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendAdvisorMessage(); }
}

function sendAdvisorChip(btn) {
  document.getElementById('advisor-input').value = btn.textContent;
  sendAdvisorMessage();
}

async function sendAdvisorMessage() {
  const input = document.getElementById('advisor-input');
  const text  = input.value.trim();
  if (!text) return;

  const sendBtn = document.getElementById('advisor-send-btn');
  input.value = '';
  sendBtn.disabled = true;

  const msgs = document.getElementById('advisor-messages');

  // Hide welcome on first message
  const welcome = msgs.querySelector('.advisor-welcome');
  if (welcome) welcome.style.display = 'none';

  // Render user message
  msgs.innerHTML += `<div class="advisor-msg"><div class="advisor-msg-user">${esc(text)}</div></div>`;

  // Thinking indicator
  const thinkId = 'advisor-think-' + Date.now();
  msgs.innerHTML += `<div class="advisor-thinking" id="${thinkId}">Thinking…</div>`;
  msgs.scrollTop = msgs.scrollHeight;

  advisorHistory.push({ role: 'user', content: text });

  try {
    const res  = await fetchWithTimeout('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: advisorHistory }),
    }, 30000);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    const reply = data.reply;
    advisorHistory.push({ role: 'assistant', content: reply });

    document.getElementById(thinkId)?.remove();

    // Show any changes made
    let changesHtml = '';
    if (data.changes?.length) {
      changesHtml = `<div class="advisor-changes">${data.changes.map(c => `✓ ${esc(c)}`).join('<br>')}</div>`;
      // Refresh dashboard data silently
      await loadProjects();
      renderAll();
    }

    msgs.innerHTML += `<div class="advisor-msg">${changesHtml}<div class="advisor-msg-reply">${esc(reply)}</div></div>`;
  } catch(e) {
    document.getElementById(thinkId)?.remove();
    msgs.innerHTML += `<div class="advisor-msg"><div class="advisor-msg-reply" style="color:var(--red)">Failed to reach advisor. Try again.</div></div>`;
  } finally {
    sendBtn.disabled = false;
    msgs.scrollTop = msgs.scrollHeight;
    input.focus();
  }
}

/* ─── DAILY CHECKLIST ───────────────────────────────────────────────────────── */
let checklistMicRec = null;
let checklistMicOn  = false;

async function loadDailyChecklist() {
  const list = document.getElementById('checklist-list');
  if (!list) return;
  const today = new Date().toISOString().split('T')[0];
  const items = await fetch(`/api/daily-checklist?date=${today}`).then(r => r.json());
  renderChecklist(items);
}

function renderChecklist(items) {
  const list = document.getElementById('checklist-list');
  const prog = document.getElementById('checklist-progress');
  const fill = document.getElementById('checklist-progress-fill');
  if (!list) return;

  const done  = items.filter(i => i.done).length;
  const total = items.length;

  if (prog) prog.textContent = total ? `${done} / ${total} done` : '';
  if (fill) fill.style.width = total ? `${Math.round((done / total) * 100)}%` : '0%';

  if (!items.length) {
    list.innerHTML = '<li class="checklist-empty">Add items above or pull from today\'s mission projects</li>';
    return;
  }

  // Undone first, done at bottom
  const sorted = [...items.filter(i => !i.done), ...items.filter(i => i.done)];
  const COLLAPSE_AT = 3;
  const expanded = list.dataset.expanded === 'true';
  const visible  = (expanded || sorted.length <= COLLAPSE_AT) ? sorted : sorted.slice(0, COLLAPSE_AT);
  const hidden   = sorted.length - COLLAPSE_AT;

  list.innerHTML = visible.map(item => `
    <li class="checklist-item${item.done ? ' checklist-done' : ''}${item.project_name ? ' has-project' : ''}" data-id="${item.id}">
      <button class="checklist-check${item.done ? ' checked' : ''}" onclick="toggleChecklistItem(${item.id})" title="${item.done ? 'Uncheck' : 'Done'}">
        ${item.done ? '✓' : ''}
      </button>
      <span class="checklist-item-body">
        <span class="checklist-item-text">${esc(item.text)}</span>
        ${item.project_name ? `<span class="checklist-item-project">${esc(item.project_name)}</span>` : ''}
      </span>
      <button class="checklist-delete" onclick="deleteChecklistItem(${item.id})" title="Remove">×</button>
    </li>
  `).join('');

  if (sorted.length > COLLAPSE_AT) {
    const toggleLi = document.createElement('li');
    toggleLi.className = 'checklist-toggle';
    toggleLi.innerHTML = expanded
      ? `<button class="checklist-toggle-btn" onclick="toggleChecklistExpand()">show less ▲</button>`
      : `<button class="checklist-toggle-btn" onclick="toggleChecklistExpand()">show all ${sorted.length} ▼</button>`;
    list.appendChild(toggleLi);
  }
}

function toggleChecklistExpand() {
  const list = document.getElementById('checklist-list');
  if (!list) return;
  list.dataset.expanded = list.dataset.expanded === 'true' ? 'false' : 'true';
  loadDailyChecklist();
}

async function addChecklistItem() {
  const input = document.getElementById('checklist-input');
  const text  = input?.value.trim();
  if (!text) return;
  input.value = '';
  await fetch('/api/daily-checklist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  loadDailyChecklist();
}

async function toggleChecklistItem(id) {
  await fetch(`/api/daily-checklist/${id}/toggle`, { method: 'PATCH' });
  loadDailyChecklist();
}

async function deleteChecklistItem(id) {
  await fetch(`/api/daily-checklist/${id}`, { method: 'DELETE' });
  loadDailyChecklist();
}

async function pullAllMissionItems() {
  const today = new Date().toISOString().split('T')[0];
  const missions = await fetch(`/api/daily-focus?date=${today}`).then(r => r.json()).catch(() => []);
  if (!missions.length) { showToast('No mission projects set for today', true); return; }

  let totalAdded = 0;
  for (const m of missions) {
    const res  = await fetch('/api/daily-checklist/pull', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_id: m.project_id, project_name: m.name }),
    });
    const data = await res.json();
    totalAdded += data.added || 0;
  }
  showToast(totalAdded ? `Pulled ${totalAdded} item${totalAdded !== 1 ? 's' : ''} onto today's list` : 'Nothing new to pull — all items already on list');
  loadDailyChecklist();
}

async function toggleChecklistMic() {
  const btn = document.getElementById('checklist-mic-btn');
  if (checklistMicOn) {
    checklistMicRec?.stop();
    checklistMicOn = false;
    if (btn) { btn.classList.remove('mic-active'); btn.textContent = '🎤'; }
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    checklistMicRec = new MediaRecorder(stream);
    const chunks = [];
    checklistMicRec.ondataavailable = e => chunks.push(e.data);
    checklistMicRec.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(chunks, { type: checklistMicRec.mimeType });
      const ext  = checklistMicRec.mimeType.includes('mp4') ? 'mp4' : 'webm';
      const form = new FormData();
      form.append('audio', blob, `checklist.${ext}`);
      try {
        const res  = await fetch('/api/transcribe', { method: 'POST', body: form });
        const data = await res.json();
        if (data.text) {
          const input = document.getElementById('checklist-input');
          if (input) { input.value = data.text.trim(); input.focus(); }
        }
      } catch(e) { showToast('Transcription failed', true); }
      if (btn) { btn.classList.remove('mic-active'); btn.textContent = '🎤'; }
    };
    checklistMicRec.start();
    checklistMicOn = true;
    if (btn) { btn.classList.add('mic-active'); btn.textContent = '⏹'; }
  } catch(e) { showToast('Mic access denied', true); }
}

/* ─── SCRATCH TASKS ─────────────────────────────────────────────────────────── */
async function loadScratchTasks() {
  const list = document.getElementById('scratch-list');
  if (!list) return;
  const tasks = await fetch('/api/scratch-tasks').then(r => r.json());
  list.innerHTML = tasks.map(t => `
    <li class="scratch-item${t.done ? ' scratch-done' : ''}" data-id="${t.id}">
      <button class="scratch-check${t.done ? ' checked' : ''}" onclick="toggleScratchTask(${t.id},${t.done ? 0 : 1})" title="${t.done ? 'Uncheck' : 'Check off'}">
        ${t.done ? '✓' : ''}
      </button>
      <span class="scratch-text">${esc(t.text)}</span>
      <button class="scratch-delete" onclick="deleteScratchTask(${t.id})" title="Delete">×</button>
    </li>
  `).join('') || '<li class="scratch-empty">No tasks yet — type one above</li>';
}

async function addScratchTask() {
  const input = document.getElementById('scratch-input');
  const text  = input?.value.trim();
  if (!text) return;
  input.value = '';
  await fetch('/api/scratch-tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  loadScratchTasks();
}

async function toggleScratchTask(id, done) {
  await fetch(`/api/scratch-tasks/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ done }),
  });
  loadScratchTasks();
}

async function deleteScratchTask(id) {
  await fetch(`/api/scratch-tasks/${id}`, { method: 'DELETE' });
  loadScratchTasks();
}

/* ─── PARTNER REPORT ────────────────────────────────────────────────────────── */
let prMicRec = null;
let prMicOn  = false;

function openPartnerReport() {
  document.getElementById('partner-report-overlay').classList.add('open');
  document.getElementById('pr-input-stage').style.display = '';
  document.getElementById('pr-report-stage').style.display = 'none';
  document.getElementById('pr-text').value = '';
  const btn = document.getElementById('pr-generate-btn');
  if (btn) { btn.disabled = false; btn.textContent = 'Generate Report →'; }
  setTimeout(() => document.getElementById('pr-text').focus(), 80);
}

function closePartnerReport() {
  document.getElementById('partner-report-overlay').classList.remove('open');
  if (prMicOn) prMicRec?.stop();
}

function prBack() {
  document.getElementById('pr-input-stage').style.display = '';
  document.getElementById('pr-report-stage').style.display = 'none';
}

async function togglePRMic() {
  const btn  = document.getElementById('pr-mic-btn');
  const area = document.getElementById('pr-text');

  if (prMicOn) {
    prMicRec?.stop();
    return;
  }

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    showToast('Mic access denied', true);
    return;
  }

  const chunks = [];
  prMicRec = new MediaRecorder(stream);
  prMicOn = true;
  if (btn) { btn.classList.add('mic-active'); btn.textContent = '🔴'; }

  prMicRec.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };

  prMicRec.onstop = async () => {
    prMicOn = false;
    stream.getTracks().forEach(t => t.stop());
    if (btn) { btn.classList.remove('mic-active'); btn.textContent = '⏳'; btn.disabled = true; }

    try {
      const blob = new Blob(chunks, { type: prMicRec.mimeType });
      const ext  = prMicRec.mimeType.includes('mp4') ? 'mp4' : 'webm';
      const form = new FormData();
      form.append('audio', blob, `report.${ext}`);
      const res  = await fetch('/api/transcribe', { method: 'POST', body: form });
      const data = await res.json();
      if (data.text) {
        const existing = area.value.trim();
        area.value = existing ? existing + ' ' + data.text : data.text;
      } else {
        showToast('No speech detected', true);
      }
    } catch {
      showToast('Transcription failed', true);
    } finally {
      if (btn) { btn.textContent = '🎤'; btn.disabled = false; }
    }
  };

  prMicRec.start();
}

let _lastReportStructured = null; // store structured data for PDF

async function generatePartnerReport() {
  const text = document.getElementById('pr-text')?.value?.trim();
  if (!text) { showToast('Dictate or type your updates first', true); return; }

  const btn = document.getElementById('pr-generate-btn');
  btn.disabled = true;
  btn.textContent = 'Generating…';

  try {
    const res  = await fetch('/api/partner-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');

    _lastReportStructured = data.structured || null;

    const box = document.getElementById('pr-report-box');
    box.innerText = data.report;
    document.getElementById('pr-input-stage').style.display  = 'none';
    document.getElementById('pr-report-stage').style.display = '';

    // Auto-save to dashboard including structured JSON
    const today = new Date().toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
    await fetch('/api/partner-reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: `Partner Update — ${today}`, content: data.report, structured: data.structured }),
    });
    updateSavedReportsBadge();
  } catch(e) {
    showToast(e.message, true);
    btn.disabled = false;
    btn.textContent = 'Generate Report →';
  }
}

async function updateSavedReportsBadge() {
  try {
    const res   = await fetch('/api/partner-reports');
    const items = await res.json();
    const badge = document.getElementById('badge-saved-reports');
    if (badge) {
      badge.textContent = items.length;
      badge.style.display = items.length ? '' : 'none';
    }
  } catch(e) {}
}

async function loadSavedReports() {
  try {
    const res   = await fetch('/api/partner-reports');
    const items = await res.json();
    renderSavedReports(items);
    const badge = document.getElementById('badge-saved-reports');
    if (badge) { badge.textContent = items.length; badge.style.display = items.length ? '' : 'none'; }
  } catch(e) { console.error('loadSavedReports:', e); }
}

function renderSavedReports(items) {
  const container = document.getElementById('saved-reports-list');
  if (!container) return;
  if (!items.length) {
    container.innerHTML = `<div class="log-empty"><div class="log-empty-icon">📁</div>No saved reports yet. Generate one from the Partner Report button.</div>`;
    return;
  }
  container.innerHTML = items.map(r => {
    const preview = r.content.substring(0, 160).replace(/\n/g, ' ') + '…';
    const date    = formatDateTime(r.created_at);
    return `
    <div class="saved-report-card" id="saved-report-${r.id}">
      <div class="saved-report-header">
        <div>
          <div class="saved-report-title">${esc(r.title)}</div>
          <div class="saved-report-date">${date}</div>
        </div>
        <div class="saved-report-actions">
          <button class="btn-secondary" style="font-size:11px;padding:5px 12px" onclick="reopenSavedReport(${r.id})">Open</button>
          <button class="btn-secondary" style="font-size:11px;padding:5px 12px" onclick="pdfSavedReport(${r.id})">📄 PDF</button>
          <button class="saved-report-delete" onclick="deleteSavedReport(${r.id})">×</button>
        </div>
      </div>
      <div class="saved-report-preview">${esc(preview)}</div>
    </div>`;
  }).join('');
}

function reopenSavedReport(id) {
  const card = document.getElementById(`saved-report-${id}`);
  // Get content from server
  fetch('/api/partner-reports').then(r => r.json()).then(items => {
    const report = items.find(x => x.id === id);
    if (!report) return;
    // Open partner report panel with this content
    openPartnerReport();
    setTimeout(() => {
      const box = document.getElementById('pr-report-box');
      if (box) box.innerText = report.content;
      document.getElementById('pr-input-stage').style.display  = 'none';
      document.getElementById('pr-report-stage').style.display = '';
    }, 50);
  });
}

function pdfSavedReport(id) {
  fetch('/api/partner-reports').then(r => r.json()).then(items => {
    const report = items.find(x => x.id === id);
    if (!report) return;
    const today = new Date().toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric', year:'numeric' });
    // Use stored structured JSON if available for clean PDF
    let structured = null;
    try { if (report.structured) structured = JSON.parse(report.structured); } catch(e) {}
    downloadReportPDF(structured);
  });
}

async function deleteSavedReport(id) {
  await fetch(`/api/partner-reports/${id}`, { method: 'DELETE' });
  await loadSavedReports();
  showToast('Report deleted');
}

function copyPartnerReport() {
  const text = document.getElementById('pr-report-box')?.innerText;
  if (!text) return;
  navigator.clipboard.writeText(text).then(() => showToast('✓ Copied to clipboard'));
}

function downloadReportPDF(structuredOverride) {
  const today = new Date().toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric', year:'numeric' });
  const structured = structuredOverride || _lastReportStructured;

  // If we have structured data, build clean HTML directly — no parsing
  if (structured?.projects?.length) {
    const projectsHTML = structured.projects.map(p => `
      <div class="project">
        <div class="project-name">${p.name}</div>
        <div class="project-body">${p.body}</div>
        ${p.nextSteps?.length ? `
        <div class="next-label">Next Steps</div>
        ${p.nextSteps.map(s => `<div class="bullet"><span class="dash">&mdash;</span><span>${s}</span></div>`).join('')}
        ` : ''}
      </div>`).join('');

    const win = window.open('', '_blank');
    win.document.write(buildReportHTML(today, projectsHTML));
    win.document.close();
    return;
  }

  // Fallback: parse plain text (for saved reports without structured data)
  const text  = document.getElementById('pr-report-box')?.innerText || '';

  // Build structured HTML — group bullets under their project header
  const lines = text.split('\n');
  const SUB_HEADERS = ['NEXT STEPS', 'ACTION ITEMS', 'NOTES'];
  // Lines to skip entirely
  const JUNK = /^(BEAST BROADHEADS|BOWMAR ARCHERY|PROJECT UPDATE|CONFIDENTIAL|—\s*--|---+|\s*--\s*$)/i;
  let html = '';
  let inSection = false;
  let inSubSection = false;
  let sectionCount = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (JUNK.test(trimmed)) continue;
    // Skip bare date lines at the top
    if (/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s/i.test(trimmed) && sectionCount === 0) continue;

    const isAllCaps = trimmed === trimmed.toUpperCase() && trimmed.length > 3 && !/^[•\-·—]/.test(trimmed) && !/^\d/.test(trimmed);
    const isSubHeader = SUB_HEADERS.includes(trimmed);
    const isMeta = /^(Status:|Owner:|Goal:)/.test(trimmed);
    const isBullet = /^[•\-·—]\s+\S/.test(trimmed);
    const isJunkSep = /^[—\-]+$/.test(trimmed) || trimmed === '--';

    if (isMeta || isJunkSep) continue;

    if (isAllCaps && !isSubHeader) {
      if (inSection)    html += `</div></div>`;
      if (inSubSection) { html += `</div>`; inSubSection = false; }
      html += `<div class="section-block"><div class="section-header"><div class="section-accent"></div><div class="section-name">${trimmed}</div></div><div class="section-body">`;
      inSection = true;
      sectionCount++;
    } else if (isSubHeader) {
      if (inSection)    { html += `</div></div>`; inSection = false; }
      html += `<div class="sub-section-block"><div class="sub-header">${trimmed}</div>`;
      inSubSection = true;
    } else if (isBullet) {
      const content = trimmed.replace(/^[•\-·—]\s*/, '');
      html += `<div class="bullet"><span class="bullet-dot">—</span><span>${content}</span></div>`;
    } else {
      html += `<div class="body-line">${trimmed}</div>`;
    }
  }
  if (inSection)    html += `</div></div>`;
  if (inSubSection) html += `</div>`;

  const win = window.open('', '_blank');
  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Beast Broadheads — Executive Project Update</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@400;700;900&family=DM+Sans:wght@300;400;500;600&display=swap');
    * { margin:0; padding:0; box-sizing:border-box; }
    body {
      font-family: 'DM Sans', Arial, sans-serif;
      font-size: 10.5pt;
      color: #1a1a1a;
      background: #fff;
    }
    .cover-header {
      background: #111;
      padding: 40px 1in 32px;
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      border-bottom: 4px solid #C4A05A;
    }
    .cover-logo {
      font-family: 'Barlow Condensed', sans-serif;
      font-size: 34pt;
      font-weight: 900;
      letter-spacing: 5px;
      text-transform: uppercase;
      color: #fff;
      line-height: 1;
    }
    .cover-sub {
      font-size: 7.5pt;
      letter-spacing: 4px;
      text-transform: uppercase;
      color: #C4A05A;
      margin-top: 7px;
      font-weight: 500;
    }
    .cover-date-block { text-align: right; }
    .cover-report-type {
      font-size: 7pt;
      letter-spacing: 3px;
      text-transform: uppercase;
      color: #666;
      margin-bottom: 5px;
    }
    .cover-date {
      font-family: 'Barlow Condensed', sans-serif;
      font-size: 13pt;
      font-weight: 700;
      letter-spacing: 2px;
      color: #fff;
    }
    .body-wrap { padding: 48px 1in 80px; }
    .section-block { margin-bottom: 40px; page-break-inside: avoid; break-inside: avoid; display: table; width: 100%; }
    .sub-section-block { page-break-inside: avoid; break-inside: avoid; }
    .section-header {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-bottom: 14px;
      padding-bottom: 12px;
      border-bottom: 1px solid #ddd;
    }
    .section-accent {
      width: 4px;
      height: 30px;
      background: #C4A05A;
      border-radius: 2px;
      flex-shrink: 0;
    }
    .section-name {
      font-family: 'Barlow Condensed', sans-serif;
      font-size: 18pt;
      font-weight: 900;
      letter-spacing: 2.5px;
      text-transform: uppercase;
      color: #111;
      line-height: 1;
    }
    .section-body { padding-left: 18px; }
    .bullet {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 8px;
      line-height: 1.7;
      font-size: 10.5pt;
      color: #222;
    }
    .bullet-dot {
      color: #C4A05A;
      font-weight: 700;
      flex-shrink: 0;
      margin-top: 1px;
    }
    .body-line {
      font-size: 10.5pt;
      color: #333;
      margin-bottom: 6px;
      line-height: 1.7;
      padding-left: 18px;
    }
    .sub-section-block {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 2px solid #111;
      page-break-inside: avoid;
    }
    .sub-header {
      font-family: 'Barlow Condensed', sans-serif;
      font-size: 10pt;
      font-weight: 700;
      letter-spacing: 3px;
      text-transform: uppercase;
      color: #888;
      margin-bottom: 14px;
    }
    .doc-footer {
      position: fixed;
      bottom: 0; left: 0; right: 0;
      padding: 10px 1in;
      border-top: 1px solid #e8e8e8;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #fff;
    }
    .footer-left { font-size: 7pt; letter-spacing: 2px; text-transform: uppercase; color: #bbb; }
    .footer-right { font-size: 7pt; letter-spacing: 2px; text-transform: uppercase; color: #C4A05A; font-weight: 600; }
    @media print {
      @page { margin: 1in; size: letter; }
      body { padding: 0; }
      .cover-header { padding-left: 0; padding-right: 0; }
      .body-wrap { padding-left: 0; padding-right: 0; }
      .doc-footer { padding-left: 0; padding-right: 0; position: fixed; bottom: 0; left: 0; right: 0; }
    }
  </style>
</head>
<body>
  <div class="cover-header">
    <div>
      <div class="cover-logo">Beast Broadheads</div>
      <div class="cover-sub">Bowmar Archery &nbsp;·&nbsp; Executive Project Update</div>
    </div>
    <div class="cover-date-block">
      <div class="cover-report-type">Confidential</div>
      <div class="cover-date">${today}</div>
    </div>
  </div>
  <div class="body-wrap">${html}</div>
  <div class="doc-footer">
    <div class="footer-left">Confidential — Internal Use Only</div>
    <div class="footer-right">Beast Broadheads / Bowmar Archery</div>
  </div>
  <script>setTimeout(() => window.print(), 400);<\/script>
</body>
</html>`);
  win.document.close();
}

function buildReportHTML(today, bodyHTML) {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Beast Broadheads — Executive Project Update</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;900&family=DM+Sans:wght@400;500&display=swap');
* { margin:0; padding:0; box-sizing:border-box; }
body { font-family:'DM Sans',Arial,sans-serif; font-size:11pt; color:#1a1a1a; background:#fff; }
.header { background:#111; padding:36px 72px 28px; display:flex; justify-content:space-between; align-items:flex-end; border-bottom:4px solid #C4A05A; }
.logo { font-family:'Barlow Condensed',sans-serif; font-size:32pt; font-weight:900; letter-spacing:5px; color:#fff; text-transform:uppercase; }
.sub  { font-size:8pt; letter-spacing:4px; text-transform:uppercase; color:#C4A05A; margin-top:6px; }
.date-block { text-align:right; }
.conf { font-size:7pt; letter-spacing:3px; text-transform:uppercase; color:#555; margin-bottom:4px; }
.date { font-family:'Barlow Condensed',sans-serif; font-size:13pt; font-weight:700; letter-spacing:2px; color:#fff; }
.content { padding:40px 72px 72px; }
.project { margin-bottom:32px; padding-bottom:32px; border-bottom:1px solid #eee; page-break-inside:avoid; break-inside:avoid; }
.project:last-child { border-bottom:none; }
.project-name { font-family:'Barlow Condensed',sans-serif; font-size:17pt; font-weight:900; letter-spacing:2px; text-transform:uppercase; color:#111; border-left:4px solid #C4A05A; padding-left:12px; margin-bottom:10px; }
.project-body { font-size:11pt; line-height:1.7; color:#222; margin-bottom:14px; padding-left:16px; }
.next-label { font-family:'Barlow Condensed',sans-serif; font-size:9pt; font-weight:700; letter-spacing:3px; text-transform:uppercase; color:#999; margin-bottom:6px; padding-left:16px; }
.bullet { display:flex; gap:10px; font-size:11pt; line-height:1.6; color:#333; margin-bottom:4px; padding-left:16px; }
.dash { color:#C4A05A; font-weight:700; flex-shrink:0; }
.footer { position:fixed; bottom:0; left:0; right:0; border-top:1px solid #ddd; padding:8px 72px; display:flex; justify-content:space-between; background:#fff; font-size:7pt; letter-spacing:2px; text-transform:uppercase; }
.footer-l { color:#bbb; }
.footer-r { color:#C4A05A; font-weight:600; }
@media print {
  @page { margin:0.85in; size:letter; }
  .header,.footer { padding-left:0; padding-right:0; }
  .content { padding-left:0; padding-right:0; }
}
</style>
</head>
<body>
<div class="header">
  <div><div class="logo">Beast Broadheads</div><div class="sub">Bowmar Archery &nbsp;·&nbsp; Executive Project Update</div></div>
  <div class="date-block"><div class="conf">Confidential</div><div class="date">${today}</div></div>
</div>
<div class="content">${bodyHTML}</div>
<div class="footer"><span class="footer-l">Confidential — Internal Use Only</span><span class="footer-r">Beast Broadheads / Bowmar Archery</span></div>
<script>setTimeout(() => window.print(), 500);<\/script>
</body></html>`;
}

function emailPartnerReport() {
  const text    = document.getElementById('pr-report-box')?.innerText || '';
  const today   = new Date().toLocaleDateString('en-US', { month:'short', day:'numeric' });
  const subject = encodeURIComponent(`Beast Broadheads Project Update — ${today}`);
  const body    = encodeURIComponent(text);
  // Use direct send if SMTP is configured, otherwise mailto
  if (window._smtpConfigured) {
    sendReportEmail(text, today);
  } else {
    window.location.href = `mailto:josh@bowmararchery.com?subject=${subject}&body=${body}`;
    showToast('Opening email to Josh…');
  }
}

async function sendReportEmail(text, today) {
  const btn = document.querySelector('.pr-email-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
  try {
    const res = await fetch('/api/send-notification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to_email: 'josh@bowmararchery.com',
        to_name: 'Josh Bowmar',
        subject: `Beast Broadheads Project Update — ${today}`,
        message: text,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    showToast('✓ Report sent to Josh');
    closePartnerReport();
  } catch(e) {
    // Fall back to mailto
    const subject = encodeURIComponent(`Beast Broadheads Project Update — ${today}`);
    const body    = encodeURIComponent(text);
    window.location.href = `mailto:josh@bowmararchery.com?subject=${subject}&body=${body}`;
    if (btn) { btn.disabled = false; btn.textContent = '📧 Email to Josh →'; }
  }
}

/* ─── QUICK DEBRIEF ─────────────────────────────────────────────────────────── */
let debriefMicRec = null;
let debriefMicActive = false;
let debriefParsed = null; // holds last Claude response

function openDebrief() {
  document.getElementById('debrief-overlay').classList.add('open');
  document.getElementById('debrief-input-stage').style.display = '';
  document.getElementById('debrief-preview-stage').style.display = 'none';
  document.getElementById('debrief-text').value = '';
  document.getElementById('debrief-parse-btn').disabled = false;
  document.getElementById('debrief-parse-btn').textContent = 'Parse with Claude →';
  setTimeout(() => document.getElementById('debrief-text').focus(), 80);
}

function closeDebrief() {
  document.getElementById('debrief-overlay').classList.remove('open');
  if (debriefMicActive) { debriefMicRec?.stop(); }
}

function debriefBack() {
  document.getElementById('debrief-input-stage').style.display = '';
  document.getElementById('debrief-preview-stage').style.display = 'none';
}

async function toggleDebriefMic() {
  const btn  = document.getElementById('debrief-mic-btn');
  const area = document.getElementById('debrief-text');

  if (debriefMicActive) {
    debriefMicRec?.stream?.getTracks().forEach(t => t.stop());
    debriefMicRec?.stop();
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    const recorder = new MediaRecorder(stream);
    debriefMicRec = recorder;
    debriefMicActive = true;
    if (btn) { btn.classList.add('mic-active'); btn.textContent = '⏹ Stop'; }
    showToast('Recording… tap Stop when done');

    recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
    recorder.onstop = async () => {
      debriefMicActive = false;
      stream.getTracks().forEach(t => t.stop());
      if (btn) { btn.classList.remove('mic-active'); btn.textContent = '🎤 Record'; }
      if (!chunks.length) return;

      btn.textContent = 'Transcribing…';
      btn.disabled = true;
      try {
        const blob = new Blob(chunks, { type: recorder.mimeType });
        const form = new FormData();
        form.append('audio', blob, 'audio.webm');
        const res  = await fetch('/api/transcribe', { method: 'POST', body: form });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        area.value = (area.value ? area.value + ' ' : '') + data.text.trim();
        showToast('✓ Transcribed — review and parse');
      } catch(e) {
        showToast('Transcription failed: ' + e.message, true);
      } finally {
        btn.textContent = '🎤 Record';
        btn.disabled = false;
      }
    };
    recorder.start();
  } catch(e) {
    debriefMicActive = false;
    showToast('Mic access denied or unavailable', true);
  }
}

async function parseDebrief() {
  const text = document.getElementById('debrief-text').value.trim();
  if (!text) { showToast('Nothing to parse — type or dictate first', true); return; }

  const btn = document.getElementById('debrief-parse-btn');
  btn.disabled = true;
  btn.textContent = 'Parsing…';

  try {
    const res = await fetch('/api/debrief', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    const data = await res.json();
    if (!res.ok) { showToast(data.error || 'Parse failed', true); btn.disabled = false; btn.textContent = 'Parse with Claude →'; return; }

    debriefParsed = data;
    renderDebriefPreview(data);
    document.getElementById('debrief-input-stage').style.display = 'none';
    document.getElementById('debrief-preview-stage').style.display = '';
  } catch(e) {
    showToast('Failed to reach server', true);
    btn.disabled = false;
    btn.textContent = 'Parse with Claude →';
  }
}

function renderDebriefPreview(data) {
  const container = document.getElementById('debrief-preview-entries');

  if (!data.entries?.length && !data.action_items?.length) {
    container.innerHTML = `<div style="color:var(--text3);padding:24px 0;text-align:center;font-style:italic">Claude couldn't match anything to your projects. Try mentioning project names.</div>`;
    return;
  }

  container.innerHTML = (data.entries || []).map((entry, i) => `
    <div class="debrief-entry-card" id="debrief-card-${i}">
      <div class="debrief-entry-header">
        <div class="debrief-entry-project">${esc(entry.project_name)}</div>
        <div class="debrief-entry-confidence debrief-conf-${entry.confidence}">${entry.confidence}</div>
        <button class="debrief-remove-btn" onclick="removeDebriefEntry(${i})">Remove</button>
      </div>
      <textarea class="debrief-entry-text" id="debrief-entry-text-${i}">${esc(entry.log_entry)}</textarea>
    </div>
  `).join('');

  // Action items section
  const unmatched = document.getElementById('debrief-unmatched');
  let extras = '';
  if (data.action_items?.length) {
    extras += `<div class="debrief-extras-section">
      <div class="debrief-extras-label">📌 Action Items extracted</div>
      ${data.action_items.map((a, i) => `<div class="debrief-extra-item" id="debrief-ai-${i}" style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <span>· ${esc(a.text)}${a.project_name ? ` <span style="color:var(--text3)">→ ${esc(a.project_name)}</span>` : ''}</span>
        <button onclick="removeDebriefActionItem(${i})" style="background:none;border:none;color:var(--text3);cursor:pointer;font-size:14px;padding:2px 4px;flex-shrink:0" title="Don't add this">✕</button>
      </div>`).join('')}
    </div>`;
  }
  if (data.unmatched?.length) {
    extras += `<div class="debrief-extras-section" style="margin-top:8px">
      <div class="debrief-extras-label" style="color:var(--text3)">⚠️ Unmatched</div>
      ${data.unmatched.map(u => `<div class="debrief-extra-item" style="color:var(--text3)">· ${esc(u)}</div>`).join('')}
    </div>`;
  }
  unmatched.innerHTML = extras;
}

function removeDebriefEntry(i) {
  if (debriefParsed?.entries) debriefParsed.entries[i] = null;
  const card = document.getElementById(`debrief-card-${i}`);
  if (card) card.style.display = 'none';
}

function removeDebriefActionItem(i) {
  if (debriefParsed?.action_items) debriefParsed.action_items[i] = null;
  const el = document.getElementById(`debrief-ai-${i}`);
  if (el) el.style.display = 'none';
}

function fetchWithTimeout(url, opts, ms = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { ...opts, signal: controller.signal }).finally(() => clearTimeout(timer));
}

async function logAllDebrief() {
  if (!debriefParsed) return;
  const btn = document.querySelector('.debrief-log-all-btn');
  btn.disabled = true;
  btn.textContent = 'Logging…';

  const entries = (debriefParsed.entries || []).filter((e, i) => {
    if (!e) return false;
    const ta = document.getElementById(`debrief-entry-text-${i}`);
    if (ta) e.log_entry = ta.value.trim();
    return e.log_entry;
  });

  try {
    await Promise.all(entries.map(entry =>
      fetchWithTimeout('/api/updates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: entry.project_id,
          project_name: entry.project_name,
          note: entry.log_entry,
          source: 'debrief',
        }),
      })
    ));

    const actionItems = (debriefParsed.action_items || []).filter(Boolean);
    await Promise.all(actionItems.map(item =>
      fetchWithTimeout('/api/action-items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: item.text,
          project_id: item.project_id || null,
          project_name: item.project_name || null,
          priority: 'normal',
        }),
      })
    ));

    closeDebrief();
    showToast(`✓ Logged ${entries.length} update${entries.length !== 1 ? 's' : ''}${actionItems.length ? ` + ${actionItems.length} action item${actionItems.length !== 1 ? 's' : ''}` : ''}`);
    await loadUpdates();
    await loadActionItems();
    renderAll();
  } catch(e) {
    showToast(e.name === 'AbortError' ? 'Logging timed out — try again' : 'Failed to log some entries', true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Log All →';
  }
}

/* ─── DAILY MISSION ──────────────────────────────────────────────────────────── */
async function loadDailyFocus() {
  try {
    const [focusRes, unfinishedRes] = await Promise.all([
      fetch('/api/daily-focus'),
      fetch('/api/daily-focus/unfinished'),
    ]);
    state.dailyFocus  = await focusRes.json();
    state.unfinished  = await unfinishedRes.json();
    renderDailyFocus();
    updateNavBadges();
  } catch(e) { console.error('loadDailyFocus:', e); }
}

function renderDailyFocus() {
  const cards   = document.getElementById('mission-cards');
  const picker  = document.getElementById('mission-picker-section');
  const sub     = document.getElementById('mission-date-sub');
  const score   = document.getElementById('mission-score');
  if (!cards) return;

  const today   = new Date().toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric' });
  const done    = state.dailyFocus.filter(f => f.completed).length;
  const total   = state.dailyFocus.length;
  if (sub) sub.textContent = today;
  // Tally individual steps across all missions
  let stepDone = 0, stepTotal = 0;
  for (const f of state.dailyFocus) {
    try {
      const tasks = JSON.parse(f.mission_tasks || '[]');
      stepTotal += tasks.length;
      stepDone  += tasks.filter(t => t.done).length;
    } catch(e) {}
  }

  if (score && total > 0) {
    score.innerHTML = `
      <div class="mission-score-missions">
        <span class="mission-score-num">${done}</span><span class="mission-score-sep">/</span><span class="mission-score-total">${total}</span>
        <span class="mission-score-label">MISSIONS</span>
      </div>
      ${stepTotal > 0 ? `
      <div class="mission-score-steps">
        <span class="mission-score-step-num">${stepDone}/${stepTotal}</span>
        <span class="mission-score-step-label">steps complete</span>
      </div>` : ''}`;
  } else if (score) {
    score.innerHTML = '';
  }

  // Separate active from completed missions
  const activeMissions    = state.dailyFocus.filter(f => !f.completed);
  const completedMissions = state.dailyFocus.filter(f => f.completed);

  // Completed strip — slim done chips above the board
  if (completedMissions.length > 0) {
    cards.innerHTML = `<div class="mission-done-strip">
      ${completedMissions.map(f => `
        <div class="mission-done-chip">
          <span class="mission-done-check">✓</span>
          <span class="mission-done-name">${esc(f.name)}</span>
          <button class="mission-done-undo" onclick="toggleMissionComplete(${f.id}, false)" title="Reopen">↩</button>
        </div>`).join('')}
    </div>`;
  } else {
    cards.innerHTML = '';
  }

  // Active mission slots (up to 5 minus completed count, always show 5 - completed.length slots)
  const activeSlots = 5 - completedMissions.length;
  const slots = Array.from({ length: activeSlots }, (_, i) => activeMissions[i] || null);
  cards.innerHTML += slots.map((f, i) => {
    const slotNum = completedMissions.length + i + 1;
    if (!f) {
      return `
      <div class="mission-card mission-empty" onclick="focusMissionPicker()">
        <div class="mission-num-block"><div class="mission-num">${String(slotNum).padStart(2,'0')}</div></div>
        <div class="mission-empty-body">
          <div class="mission-empty-label">＋ Add Mission</div>
          <div class="mission-empty-sub">Click to assign a project to this slot</div>
        </div>
      </div>`;
    }
    const goalDays  = daysUntil(f.goal_date);
    const overdue   = goalDays !== null && goalDays < 0;
    let tasks = [];
    try { tasks = JSON.parse(f.mission_tasks || '[]'); } catch(e) {}
    const taskDone  = tasks.filter(t => t.done).length;
    const taskTotal = tasks.length;
    const taskPct   = taskTotal > 0 ? Math.round((taskDone / taskTotal) * 100) : 0;

    const taskListHtml = tasks.map(t => `
      <label class="mission-task-item ${t.done ? 'mission-task-done' : ''}" onclick="event.stopPropagation()">
        <input type="checkbox" ${t.done ? 'checked' : ''}
               onchange="toggleMissionTask(${f.id}, ${t.id}, this.checked)">
        <span class="mission-task-text">${esc(t.text)}</span>
        <button class="mission-task-del" onclick="event.preventDefault();deleteMissionTask(${f.id},${t.id})">×</button>
      </label>`).join('');

    return `
    <div class="mission-card ${f.completed ? 'mission-done' : ''} mission-status-${f.status}">
      <div class="mission-num-block">
        <div class="mission-num">${String(i+1).padStart(2,'0')}</div>
        ${taskTotal > 0 ? `<div class="mission-task-count ${taskDone===taskTotal?'all-done':''}">${taskDone}/${taskTotal}</div>` : ''}
      </div>
      <div class="mission-body">
        <div class="mission-top">
          <div class="mission-name ${f.completed ? 'mission-name-done' : ''}" onclick="openEditProjectModal(${f.project_id})">${esc(f.name)}</div>
          <div class="mission-badges">
            <span class="badge ${f.status}">${f.status}</span>
            ${f.goal_date ? `<span class="date-cell ${overdue?'overdue':''}" style="font-size:10px">🎯 ${formatDate(f.goal_date)}</span>` : ''}
            ${ownerTagSmall(f.owner)}
          </div>
        </div>
        ${taskTotal > 0 ? `<div class="mission-progress-bar"><div class="mission-progress-fill" style="width:${taskPct}%"></div></div>` : ''}
        <div class="mission-task-list" onclick="event.stopPropagation()">
          ${taskListHtml}
          <div class="mission-add-task-row">
            <input type="text" class="mission-add-task-input" id="mission-task-input-${f.id}"
                   placeholder="＋ Add a step… press Enter"
                   onkeydown="if(event.key==='Enter'){event.preventDefault();addMissionTask(${f.id},this)}">
          </div>
        </div>
      </div>
      <div class="mission-actions">
        <button class="mission-check ${f.completed ? 'checked' : ''}" onclick="toggleMissionComplete(${f.id}, ${!f.completed})" title="${f.completed ? 'Mark incomplete' : 'Mark handled'}">
          ${f.completed ? '✓' : '○'}
        </button>
        <button class="mission-remove" onclick="removeMission(${f.id})" title="Remove">×</button>
      </div>
    </div>`;
  }).join('');

  // Picker — available projects not yet on today's board
  const focusedIds = new Set(state.dailyFocus.map(f => f.project_id));
  const available  = state.projects.filter(p => p.status !== 'done' && p.status !== 'on-deck' && !focusedIds.has(p.id));

  if (activeMissions.length >= 5) {
    picker.innerHTML = `<div class="mission-picker-full">🎯 Mission board is full — handle your 5 and come back.</div>`;
    picker.style.display = '';
    return;
  }

  // Hidden by default — user opens it with the add button
  if (!picker.dataset.open) {
    picker.style.display = 'none';
    return;
  }

  // ── Unfinished from previous days ──
  const unfinEl = document.getElementById('mission-unfinished-section');
  if (unfinEl) renderUnfinished(unfinEl);

  // Show preview button only when there's nothing unfinished yet (helps new users understand)
  const previewBtn = document.getElementById('mission-unfinished-preview-btn');
  if (previewBtn) previewBtn.style.display = state.unfinished.length === 0 ? '' : 'none';

  picker.style.display = '';
  picker.innerHTML = `
    <div class="mission-picker-header" id="mission-picker-header">
      <div class="section-title">Add to Today's Mission</div>
      <div style="display:flex;align-items:center;gap:12px">
        <div class="section-count">${available.length} available — sorted by priority</div>
        <button onclick="closeMissionPicker()" style="background:none;border:none;cursor:pointer;color:var(--text3);font-size:16px;line-height:1;padding:0 2px" title="Close">×</button>
      </div>
    </div>
    <div class="mission-picker-list" id="mission-picker-list">
      ${available.length === 0
        ? `<div style="color:var(--text3);font-size:13px;padding:16px 0">All active projects are on your board.</div>`
        : available.map(p => {
          const goalDays = daysUntil(p.goal_date);
          const overdue  = goalDays !== null && goalDays < 0;
          return `
          <div class="mission-pick-row" onclick="addMission(${p.id})">
            <span class="badge ${p.status}" style="flex-shrink:0">${p.status}</span>
            <div class="mission-pick-name">${esc(p.name)}</div>
            ${p.goal_date ? `<span class="date-cell ${overdue ? 'overdue':''}" style="font-size:10px;margin-left:auto;flex-shrink:0">🎯 ${formatDate(p.goal_date)}</span>` : ''}
            ${ownerTagSmall(p.owner)}
            <span class="mission-pick-add">＋</span>
          </div>`;
        }).join('')}
    </div>`;
}

function renderUnfinished(el) {
  if (!state.unfinished || state.unfinished.length === 0) {
    el.innerHTML = '';
    return;
  }
  const totalSteps = state.unfinished.reduce((sum, p) => sum + p.tasks.length, 0);
  el.innerHTML = `
    <div class="unfinished-section">
      <div class="section-header" style="margin-bottom:12px">
        <div class="section-title" style="color:var(--yellow)">⚠ Unfinished — ${totalSteps} step${totalSteps!==1?'s':''} carrying over</div>
        <div class="section-count">${state.unfinished.length} project${state.unfinished.length!==1?'s':''} with open items</div>
      </div>
      ${state.unfinished.map(p => {
        const alreadyOn = state.dailyFocus.some(f => Number(f.project_id) === Number(p.project_id));
        return `
        <div class="unfinished-card">
          <div class="unfinished-card-top">
            <div class="unfinished-project-name">${esc(p.name)}</div>
            <div style="display:flex;align-items:center;gap:8px">
              <span class="badge ${p.status}">${p.status}</span>
              <button class="btn-carry-forward" onclick="carryForward(${p.project_id})" ${state.dailyFocus.length>=5&&!alreadyOn?'disabled title="Mission board full"':''}>
                ${alreadyOn ? '＋ Merge to today' : '↑ Carry forward'}
              </button>
            </div>
          </div>
          <div class="unfinished-steps">
            ${p.tasks.map(t => `<div class="unfinished-step">◦ ${esc(t.text)}</div>`).join('')}
          </div>
        </div>`;
      }).join('')}
    </div>`;
}

async function carryForward(projectId) {
  const unfinProject = state.unfinished.find(p => Number(p.project_id) === Number(projectId));
  if (!unfinProject) return;

  let focusEntry = state.dailyFocus.find(f => Number(f.project_id) === Number(projectId));

  // Add to today's board if not already there
  if (!focusEntry) {
    if (state.dailyFocus.length >= 5) { showToast('Mission board full — remove a mission first', true); return; }
    const res = await fetch('/api/daily-focus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_id: projectId }),
    });
    if (!res.ok) { showToast('Failed to add mission', true); return; }
    focusEntry = await res.json();
    state.dailyFocus.push(focusEntry);
  }

  // Merge incomplete steps (skip duplicates)
  let existing = [];
  try { existing = JSON.parse(focusEntry.mission_tasks || '[]'); } catch(e) {}
  const existingTexts = new Set(existing.map(t => t.text.toLowerCase().trim()));
  const newTasks = [...existing];
  let nextId = existing.length > 0 ? Math.max(...existing.map(t => t.id)) + 1 : 1;
  for (const t of unfinProject.tasks) {
    if (!existingTexts.has(t.text.toLowerCase().trim())) {
      newTasks.push({ id: nextId++, text: t.text, done: false });
    }
  }

  await fetch(`/api/daily-focus/${focusEntry.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mission_tasks: newTasks }),
  });

  showToast(`✓ ${unfinProject.tasks.length} step${unfinProject.tasks.length!==1?'s':''} carried forward`);
  await loadDailyFocus();
}

async function previewCarryForward() {
  // Temporarily show today's incomplete steps as if it were tomorrow morning
  const preview = [];
  for (const f of state.dailyFocus) {
    let tasks = [];
    try { tasks = JSON.parse(f.mission_tasks || '[]'); } catch(e) {}
    const incomplete = tasks.filter(t => !t.done);
    if (incomplete.length === 0) continue;
    preview.push({
      project_id: f.project_id,
      name: f.name,
      status: f.status,
      owner: f.owner,
      tasks: incomplete.map(t => ({ text: t.text })),
    });
  }
  if (preview.length === 0) {
    showToast('No incomplete steps on today\'s board to preview', true);
    return;
  }
  const el = document.getElementById('mission-unfinished-section');
  const previewBtn = document.getElementById('mission-unfinished-preview-btn');
  const saved = state.unfinished;
  state.unfinished = preview;
  renderUnfinished(el);
  if (previewBtn) previewBtn.innerHTML = `<button class="btn-secondary" style="font-size:11px;opacity:0.5" onclick="resetCarryForwardPreview()">✕ Exit preview</button>`;
  // Store original back
  el.dataset.previewSaved = JSON.stringify(saved);
}

function resetCarryForwardPreview() {
  const el = document.getElementById('mission-unfinished-section');
  const previewBtn = document.getElementById('mission-unfinished-preview-btn');
  try { state.unfinished = JSON.parse(el.dataset.previewSaved || '[]'); } catch(e) { state.unfinished = []; }
  renderUnfinished(el);
  if (previewBtn) previewBtn.innerHTML = `<button class="btn-secondary" style="font-size:11px;opacity:0.5" onclick="previewCarryForward()">👁 Preview carry-forward (demo only)</button>`;
}

function focusMissionPicker() {
  const picker = document.getElementById('mission-picker-section');
  if (picker) {
    picker.dataset.open = 'true';
    renderDailyFocus();
    picker.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function closeMissionPicker() {
  const picker = document.getElementById('mission-picker-section');
  if (picker) {
    delete picker.dataset.open;
    picker.style.display = 'none';
  }
}

async function addMission(projectId) {
  if (state.dailyFocus.length >= 5) { showToast('Mission board is full — max 5', true); return; }
  try {
    const res = await fetch('/api/daily-focus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_id: projectId }),
    });
    if (!res.ok) { const e = await res.json(); showToast(e.error || 'Failed', true); return; }
    await loadDailyFocus();
    showToast('✓ Added to today\'s mission');
  } catch(e) { showToast('Failed to add mission', true); }
}

async function removeMission(focusId) {
  await fetch(`/api/daily-focus/${focusId}`, { method: 'DELETE' });
  await loadDailyFocus();
}

async function toggleMissionComplete(focusId, completed) {
  await fetch(`/api/daily-focus/${focusId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ completed }),
  });
  await loadDailyFocus();
  const done = state.dailyFocus.filter(f => f.completed).length;
  if (done === 5) showToast('🔥 All 5 missions complete. Beast.');
}

async function saveMissionGoal(focusId, goal) {
  await fetch(`/api/daily-focus/${focusId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ today_goal: goal }),
  });
}

function getMissionTasks(focusId) {
  const f = state.dailyFocus.find(x => x.id === focusId);
  if (!f) return [];
  try { return JSON.parse(f.mission_tasks || '[]'); } catch(e) { return []; }
}

async function saveMissionTasks(focusId, tasks) {
  const f = state.dailyFocus.find(x => x.id === focusId);
  if (f) f.mission_tasks = JSON.stringify(tasks); // optimistic
  renderDailyFocus();
  await fetch(`/api/daily-focus/${focusId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mission_tasks: tasks }),
  });
}

async function addMissionTask(focusId, inputEl) {
  const text = inputEl.value.trim();
  if (!text) return;
  const tasks = getMissionTasks(focusId);
  const newId = tasks.length > 0 ? Math.max(...tasks.map(t => t.id)) + 1 : 1;
  tasks.push({ id: newId, text, done: false });
  inputEl.value = '';
  await saveMissionTasks(focusId, tasks);
}

async function toggleMissionTask(focusId, taskId, done) {
  const tasks = getMissionTasks(focusId);
  const t = tasks.find(x => x.id === taskId);
  if (t) t.done = done;
  await saveMissionTasks(focusId, tasks);
  // Auto-complete mission when all tasks are checked
  if (done && tasks.every(t => t.done)) {
    await toggleMissionComplete(focusId, true);
    showToast('🔥 All steps done — mission complete!');
  }
}

async function deleteMissionTask(focusId, taskId) {
  const tasks = getMissionTasks(focusId).filter(t => t.id !== taskId);
  await saveMissionTasks(focusId, tasks);
}

/* ─── RENDER ALL ─────────────────────────────────────────────────────────────── */
function renderAll() {
  updateNavBadges();
  updatePkgCountdown();
  renderStats();
  renderActions();
  renderHotTable();
  renderTableView('critical-table', state.projects.filter(p => p.status === 'critical'), true);
  renderPackaging();
  renderKanban();
  renderAllProjects();
  renderCompletedTable();
  renderTimeline();
  renderInsights();
  renderUpdateProjectDropdown();
  renderActivityLog();
  renderTeam();
  renderEmailList();
  renderDateReview();
}

/* ─── FEATURE 1: PACKAGING COUNTDOWN ────────────────────────────────────────── */
function updatePkgCountdown() {
  const el = document.getElementById('pkg-countdown');
  if (!el) return;
  const upcoming = state.projects
    .filter(p => p.packaging_date && p.status !== 'done')
    .map(p => ({ name: p.name, days: Math.ceil((new Date(p.packaging_date + 'T00:00:00') - new Date()) / 86400000) }))
    .filter(p => p.days >= 0)
    .sort((a, b) => a.days - b.days);
  if (!upcoming.length) { el.style.display = 'none'; return; }
  const next = upcoming[0];
  const cls  = next.days <= 3 ? 'pkg-critical' : next.days <= 7 ? 'pkg-urgent' : '';
  el.style.display = '';
  el.className = `pkg-countdown ${cls}`;
  el.innerHTML = `<span class="pkg-countdown-icon">📦</span><span class="pkg-countdown-name">${esc(next.name)}</span><span class="pkg-countdown-days">${next.days}d</span>`;
}

/* ─── FEATURE 2: STALE PROJECT DETECTION ────────────────────────────────────── */
function buildStaleMap() {
  const map = {};
  for (const u of state.updates) {
    const id = Number(u.project_id);
    if (!map[id] || u.created_at > map[id]) map[id] = u.created_at;
  }
  return map;
}

function isStale(projectId, staleMap) {
  const last = staleMap[Number(projectId)];
  if (!last) return true; // never updated
  return Math.floor((new Date() - new Date(last)) / 86400000) >= 7;
}

/* ─── FEATURE 3: GLOBAL FLOATING MIC ────────────────────────────────────────── */
let globalMicRec  = null;
let globalMicOn   = false;

function toggleGlobalMic() {
  openDebrief();
}

/* ─── END OF DAY DEBRIEF ────────────────────────────────────────────────────── */
function checkEodDebrief() {
  const banner = document.getElementById('eod-debrief-banner');
  if (!banner) return;
  const hour = new Date().getHours();
  if (hour < 16 || hour >= 20) { banner.style.display = 'none'; return; }
  const key = `eod-done-${new Date().toISOString().split('T')[0]}`;
  if (localStorage.getItem(key)) { banner.style.display = 'none'; return; }
  banner.style.display = '';
}

function startEodDebrief() {
  dismissEodDebrief();
  openDebrief();
}

function dismissEodDebrief() {
  const key = `eod-done-${new Date().toISOString().split('T')[0]}`;
  localStorage.setItem(key, '1');
  const banner = document.getElementById('eod-debrief-banner');
  if (banner) banner.style.display = 'none';
}

/* ─── FRIDAY REVIEW ──────────────────────────────────────────────────────────── */
function checkFridayReview() {
  const banner = document.getElementById('friday-review-banner');
  if (!banner) return;
  const now  = new Date();
  const day  = now.getDay(); // 5 = Friday
  const hour = now.getHours();
  if (day !== 5 || hour < 16 || hour >= 21) { banner.style.display = 'none'; return; }
  const key = `friday-review-${now.toISOString().split('T')[0]}`;
  if (localStorage.getItem(key)) { banner.style.display = 'none'; return; }
  // Populate counts
  const onDeckZero = state.projects.filter(p => p.status === 'on-deck').length;
  const staleActions = state.actionItems.filter(a => !a.done && daysAgo(a.created_at) >= 30).length;
  const critical = state.projects.filter(p => p.status === 'critical').length;
  document.getElementById('fr-ondeck-count').textContent = onDeckZero;
  document.getElementById('fr-stale-count').textContent = staleActions;
  document.getElementById('fr-critical-count').textContent = critical;
  banner.style.display = '';
}

function dismissFridayReview() {
  const key = `friday-review-${new Date().toISOString().split('T')[0]}`;
  localStorage.setItem(key, '1');
  const banner = document.getElementById('friday-review-banner');
  if (banner) banner.style.display = 'none';
}

/* ─── FEATURE 4: MONDAY KICKOFF ─────────────────────────────────────────────── */
function checkMondayKickoff() {
  const el = document.getElementById('monday-kickoff');
  if (!el) return;
  const isMonday = new Date().getDay() === 1;
  if (!isMonday) return;
  const key = `kickoff-dismissed-${new Date().toISOString().split('T')[0]}`;
  if (localStorage.getItem(key)) return;

  const p = state.projects;
  const today = new Date();

  const shippedLastWeek = p.filter(x => {
    if (!x.completed_date) return false;
    return Math.floor((today - new Date(x.completed_date)) / 86400000) <= 7;
  });
  const overdue = p.filter(x => {
    if (!x.goal_date || x.status === 'done') return false;
    return new Date(x.goal_date + 'T00:00:00') < today;
  });
  const pkgThisWeek = p.filter(x => {
    if (!x.packaging_date || x.status === 'done') return false;
    const d = Math.ceil((new Date(x.packaging_date + 'T00:00:00') - today) / 86400000);
    return d >= 0 && d <= 14;
  }).sort((a,b) => new Date(a.packaging_date) - new Date(b.packaging_date));

  const body = document.getElementById('monday-kickoff-body');
  body.innerHTML = `
    <div class="kickoff-grid">
      ${shippedLastWeek.length ? `
      <div class="kickoff-section kickoff-wins">
        <div class="kickoff-section-label">✅ Shipped last week</div>
        ${shippedLastWeek.map(x => `<div class="kickoff-item">${esc(x.name)}</div>`).join('')}
      </div>` : ''}
      ${overdue.length ? `
      <div class="kickoff-section kickoff-overdue">
        <div class="kickoff-section-label">⚠️ Overdue</div>
        ${overdue.map(x => `<div class="kickoff-item">${esc(x.name)}</div>`).join('')}
      </div>` : ''}
      ${pkgThisWeek.length ? `
      <div class="kickoff-section kickoff-pkg">
        <div class="kickoff-section-label">📦 Packaging next 14 days</div>
        ${pkgThisWeek.map(x => {
          const d = Math.ceil((new Date(x.packaging_date + 'T00:00:00') - today) / 86400000);
          return `<div class="kickoff-item">${esc(x.name)} <span class="kickoff-days ${d<=7?'urgent':''}">${d}d</span></div>`;
        }).join('')}
      </div>` : ''}
      ${!shippedLastWeek.length && !overdue.length && !pkgThisWeek.length ? `<div style="color:var(--text3);font-size:13px">Clean slate — set your week.</div>` : ''}
    </div>`;
  el.style.display = '';
}

function dismissKickoff() {
  const key = `kickoff-dismissed-${new Date().toISOString().split('T')[0]}`;
  localStorage.setItem(key, '1');
  const el = document.getElementById('monday-kickoff');
  if (el) el.style.display = 'none';
}

/* ─── FEATURE 5: MORNING BRIEF ──────────────────────────────────────────────── */
async function generateMorningBrief(force = false) {
  const briefEl  = document.getElementById('morning-brief');
  const bodyEl   = document.getElementById('morning-brief-body');
  const btnEl    = document.getElementById('btn-morning-brief');
  const todayKey = `morning-brief-${new Date().toISOString().split('T')[0]}`;

  // Use cached version unless forced refresh
  if (!force) {
    const cached = localStorage.getItem(todayKey);
    if (cached) { renderMorningBrief(JSON.parse(cached)); return; }
  }

  if (briefEl) briefEl.style.display = '';
  if (btnEl)   btnEl.style.display   = 'none';
  if (bodyEl)  bodyEl.innerHTML = `<div class="brief-loading">Generating brief<span class="brief-dots">...</span></div>`;

  try {
    const res  = await fetch('/api/morning-brief', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    localStorage.setItem(todayKey, JSON.stringify(data));
    renderMorningBrief(data);
  } catch(e) {
    if (bodyEl) bodyEl.innerHTML = `<div style="color:var(--text3);font-size:12px">Brief unavailable — ${e.message}</div>`;
  }
}

function renderMorningBrief(data) {
  const briefEl = document.getElementById('morning-brief');
  const bodyEl  = document.getElementById('morning-brief-body');
  const btnEl   = document.getElementById('btn-morning-brief');
  if (!briefEl || !bodyEl) return;
  briefEl.style.display = '';
  if (btnEl) btnEl.style.display = 'none';

  const fullHtml = `
    ${data.alerts?.length ? `
    <div class="brief-alerts">
      ${data.alerts.map(a => `<div class="brief-alert">▸ ${esc(a)}</div>`).join('')}
    </div>` : ''}
    ${data.one_thing ? `
    <div class="brief-one-thing">
      <div class="brief-one-thing-label">DO THIS FIRST</div>
      <div class="brief-one-thing-text">${esc(data.one_thing)}</div>
    </div>` : ''}
    <div class="brief-priorities">
      <div class="brief-section-label">Today's priorities</div>
      ${(data.priorities || []).map((p, i) => `
        <div class="brief-priority">
          <span class="brief-num">${i+1}</span>
          <span>${esc(p)}</span>
        </div>`).join('')}
    </div>
    ${data.stat ? `<div class="brief-stat">${esc(data.stat)}</div>` : ''}
  `;

  const summaryLine = data.one_thing || (data.priorities && data.priorities[0]) || 'View brief';
  const isExpanded  = bodyEl.dataset.expanded === 'true';

  if (isExpanded) {
    bodyEl.innerHTML = `
      <div class="brief-collapse-toggle" onclick="toggleMorningBrief()" title="Collapse">
        <span class="brief-collapse-label">▾ Brief</span>
      </div>
      ${fullHtml}`;
  } else {
    bodyEl.innerHTML = `
      <div class="brief-collapse-toggle" onclick="toggleMorningBrief()" title="Expand brief">
        <span class="brief-collapse-label">▸ Brief</span>
        <span class="brief-collapse-preview">${esc(summaryLine)}</span>
      </div>`;
  }
}

function toggleMorningBrief() {
  const bodyEl = document.getElementById('morning-brief-body');
  if (!bodyEl) return;
  bodyEl.dataset.expanded = bodyEl.dataset.expanded === 'true' ? 'false' : 'true';
  const todayKey = `morning-brief-${new Date().toISOString().split('T')[0]}`;
  const cached   = localStorage.getItem(todayKey);
  if (cached) renderMorningBrief(JSON.parse(cached));
}

function initMorningBrief() {
  const todayKey = `morning-brief-${new Date().toISOString().split('T')[0]}`;
  const cached   = localStorage.getItem(todayKey);
  if (cached) {
    renderMorningBrief(JSON.parse(cached));
  } else {
    generateMorningBrief(); // auto-generate on first open each day
  }
}

/* ─── DATE DISPLAY ───────────────────────────────────────────────────────────── */
function updateDateDisplay() {
  const el = document.getElementById('dateDisplay');
  if (el) el.textContent = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

/* ─── NAV BADGES ─────────────────────────────────────────────────────────────── */
function updateNavBadges() {
  const p = state.projects;
  setText('badge-critical', p.filter(x => x.status === 'critical').length);
  setText('badge-all', p.filter(x => x.status !== 'done').length);
  setText('badge-completed', p.filter(x => x.status === 'done').length);
  setText('badge-updates', state.updates.length);
  const pending = state.emails.filter(e => e.review_status === 'pending').length;
  setText('badge-emails', pending);
  const emailBadge = document.getElementById('badge-emails');
  if (emailBadge) emailBadge.style.display = pending > 0 ? '' : 'none';
  // Action items badge — open items
  const openActions = state.actionItems.filter(i => !i.done).length;
  const actionsBadge = document.getElementById('badge-actions');
  if (actionsBadge) {
    actionsBadge.textContent = openActions;
    actionsBadge.style.display = openActions > 0 ? '' : 'none';
  }
  // Daily mission badge — incomplete missions
  const missionLeft = state.dailyFocus.filter(f => !f.completed).length;
  const missionBadge = document.getElementById('badge-mission');
  if (missionBadge) {
    missionBadge.textContent = missionLeft;
    missionBadge.style.display = missionLeft > 0 ? '' : 'none';
  }
  // Packaging badge — projects with pkg date within 60 days or overdue
  const pkgAlert = p.filter(x => x.packaging_date && x.status !== 'done' && daysUntil(x.packaging_date) <= 60).length;
  setText('badge-packaging', pkgAlert);
  const pkgBadge = document.getElementById('badge-packaging');
  if (pkgBadge) pkgBadge.style.display = pkgAlert > 0 ? '' : 'none';
}

/* ─── STATS ──────────────────────────────────────────────────────────────────── */
function renderStats() {
  const p = state.projects;
  const critical = p.filter(x => x.status === 'critical').length;
  const urgent = p.filter(x => x.status === 'urgent').length;
  const upcoming = p.filter(x => x.status === 'upcoming').length;
  const done = p.filter(x => x.status === 'done').length;
  const total = p.filter(x => x.status !== 'done').length;

  document.getElementById('stats-grid').innerHTML = `
    <div class="stat-card red" onclick="showView('critical', document.querySelector('[data-view=critical]'))">
      <div class="stat-num">${critical}</div>
      <div class="stat-label">Critical</div>
      <div class="stat-sub">Needs action today</div>
    </div>
    <div class="stat-card orange" onclick="showView('all', document.querySelector('[data-view=all]')); setFilter('urgent', document.querySelector('[data-filter=urgent]'))">
      <div class="stat-num">${urgent}</div>
      <div class="stat-label">Urgent</div>
      <div class="stat-sub">Due within 60 days</div>
    </div>
    <div class="stat-card yellow" onclick="showView('all', document.querySelector('[data-view=all]')); setFilter('upcoming', document.querySelector('[data-filter=upcoming]'))">
      <div class="stat-num">${upcoming}</div>
      <div class="stat-label">Upcoming</div>
      <div class="stat-sub">In progress</div>
    </div>
    <div class="stat-card blue" onclick="showView('all', document.querySelector('[data-view=all]'))">
      <div class="stat-num">${total}</div>
      <div class="stat-label">Active Projects</div>
      <div class="stat-sub">In pipeline</div>
    </div>
    <div class="stat-card green" onclick="showView('completed', document.querySelector('[data-view=completed]'))">
      <div class="stat-num">${done}</div>
      <div class="stat-label">Completed</div>
      <div class="stat-sub">Watch for shipments</div>
    </div>
  `;
}

/* ─── TOP 5 ACTIONS ──────────────────────────────────────────────────────────── */
function renderActions() {
  const today = new Date();
  today.setHours(0,0,0,0);

  const actions = [];
  const seen = new Set();

  const addAction = (p, text, sub, urgency, cls) => {
    if (seen.has(p.id)) return;
    seen.add(p.id);
    actions.push({ p, text, sub, urgency, cls });
  };

  const overdue = state.projects.filter(p => p.goal_date && new Date(p.goal_date + 'T00:00:00') < today && p.status !== 'done' && p.status !== 'on-deck');
  overdue.sort((a, b) => new Date(a.goal_date) - new Date(b.goal_date));
  for (const p of overdue) {
    const daysLate = Math.round((today - new Date(p.goal_date + 'T00:00:00')) / 86400000);
    addAction(p, `<strong>${p.name}</strong> — goal date missed`, `${daysLate} day${daysLate !== 1 ? 's' : ''} overdue. Needs immediate action.`, 'OVERDUE', 'overdue');
    if (actions.length >= 5) break;
  }

  if (actions.length < 5) {
    const noOwner = state.projects.filter(p => (!p.owner || p.owner === 'Unassigned') && p.status === 'critical' && !seen.has(p.id));
    for (const p of noOwner) {
      addAction(p, `Assign an owner to <strong>${p.name}</strong>`, 'Critical project with no owner. Assign someone today.', 'NO OWNER', 'today');
      if (actions.length >= 5) break;
    }
  }

  if (actions.length < 5) {
    const criticals = state.projects.filter(p => p.status === 'critical' && !seen.has(p.id));
    for (const p of criticals) {
      addAction(p, `Resolve <strong>${p.name}</strong>`, p.notes || 'Critical project needs attention.', 'TODAY', 'today');
      if (actions.length >= 5) break;
    }
  }

  if (actions.length < 5) {
    const urgents = state.projects.filter(p => p.status === 'urgent' && !seen.has(p.id));
    for (const p of urgents) {
      addAction(p, `Move forward on <strong>${p.name}</strong>`, p.notes || 'Urgent — packaging deadline approaching.', 'THIS WEEK', 'thisweek');
      if (actions.length >= 5) break;
    }
  }

  const list = document.getElementById('action-list');
  if (!list) return;
  if (actions.length === 0) {
    list.innerHTML = '<li style="padding:16px 0;color:var(--text3);font-size:13px">🎉 No critical actions right now — pipeline looks good!</li>';
    return;
  }
  list.innerHTML = actions.slice(0, 5).map((a, i) => `
    <li class="action-item" ${a.p ? `onclick="openEditProjectModal(${a.p.id})" style="cursor:pointer"` : ''}>
      <div class="action-num">${String(i+1).padStart(2,'0')}</div>
      <div class="action-text">
        <div>${a.text}</div>
        <div class="action-sub">${a.sub}</div>
      </div>
      <div class="action-urgency ${a.cls}">${a.urgency}</div>
    </li>
  `).join('');
}

/* ─── HOT RIGHT NOW TABLE ────────────────────────────────────────────────────── */
function renderHotTable() {
  const today = new Date(); today.setHours(0,0,0,0);
  const in30 = new Date(today); in30.setDate(today.getDate() + 30);

  const hot = state.projects.filter(p => {
    if (p.status === 'done' || p.status === 'on-deck') return false;
    const d = p.packaging_date ? new Date(p.packaging_date + 'T00:00:00') : (p.goal_date ? new Date(p.goal_date + 'T00:00:00') : null);
    if (!d) return p.status === 'critical';
    return d <= in30;
  }).sort((a, b) => {
    const da = a.packaging_date || a.goal_date || '9999';
    const db2 = b.packaging_date || b.goal_date || '9999';
    return da.localeCompare(db2);
  }).slice(0, 8);

  setText('hot-count', `${hot.length} project${hot.length !== 1 ? 's' : ''} need attention soon`);
  document.getElementById('hot-table').innerHTML = hot.map(p => projectTableRow(p)).join('');
}

/* ─── TABLE ROW ──────────────────────────────────────────────────────────────── */
function projectTableRow(p, showDelete = false) {
  const goalStr = formatDate(p.goal_date);
  const packStr = p.packaging_date ? formatDate(p.packaging_date) : '—';
  const goalDays = daysUntil(p.goal_date);
  const packDays = daysUntil(p.packaging_date);
  const goalClass = goalDays !== null && goalDays < 0 ? 'overdue' : (goalDays !== null && goalDays < 14 ? 'soon' : '');
  const packClass = packDays !== null && packDays < 0 ? 'overdue' : (packDays !== null && packDays < 7 ? 'soon' : '');
  const taskPct = taskPercent(p.tasks);

  // ── Latest progress log entry ──
  const latestLog = state.updates.find(u =>
    (u.project_id != null && Number(u.project_id) === Number(p.id)) ||
    (u.project_name && u.project_name.trim().toLowerCase() === p.name.trim().toLowerCase())
  );
  const logSnip = latestLog?.note
    ? esc(latestLog.note.substring(0, 160)) + (latestLog.note.length > 160 ? '…' : '')
    : null;

  // ── Feature 2: Last-updated indicator ──
  const ago = daysAgo(p.updated_at);
  const agoTier = ago === null ? '' : ago <= 7 ? 'fresh' : ago <= 21 ? 'normal' : 'stale';
  const agoLabel = ago === null ? '' : ago === 0 ? 'today' : `${ago}d ago`;

  // ── Feature 1: Inline status select ──
  const statusOptions = ['critical','urgent','upcoming','on-deck','done']
    .map(s => `<option value="${s}" ${p.status === s ? 'selected' : ''}>${s}</option>`)
    .join('');

  return `
  <tr class="project-row ${p.status}" onclick="openEditProjectModal(${p.id})">
    <td>
      <div class="proj-name">${esc(p.name)}</div>
      ${logSnip ? `<div class="proj-note proj-log-snip">${logSnip}</div>` : ''}
      ${agoLabel ? `
        <div class="last-updated-row">
          <div class="last-updated-tag ${agoTier}">${agoTier === 'stale' ? '⚠' : '🕐'} ${agoLabel}</div>
          <button class="notes-peek-btn" onclick="event.stopPropagation(); showNotesPopup(${p.id}, '${esc(p.name).replace(/'/g,"&#39;")}')">📋 Progress Log</button>
        </div>` : ''}
    </td>
    <td onclick="event.stopPropagation()">
      <select class="inline-status-select ${p.status}" onchange="changeProjectStatus(${p.id}, this.value, this)">
        ${statusOptions}
      </select>
    </td>
    <td onclick="event.stopPropagation()">
      ${clickableDate(p.id, 'goal_date', p.goal_date, goalClass, goalDays)}
    </td>
    <td onclick="event.stopPropagation()">
      ${clickableDate(p.id, 'packaging_date', p.packaging_date, packClass, packDays)}
    </td>
    <td>${ownerTag(p.owner)}</td>
    <td>
      <div class="progress-bar"><div class="progress-fill" style="width:${taskPct}%"></div></div>
      <div class="progress-label">${p.tasks || '0/0'}</div>
    </td>
    ${showDelete ? `<td onclick="event.stopPropagation()"><button class="btn-icon" onclick="confirmDelete(${p.id})" title="Delete">🗑</button></td>` : ''}
  </tr>`;
}

/* ─── RENDER TABLE VIEW ──────────────────────────────────────────────────────── */
function renderTableView(tbodyId, projects, showDelete = false) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;
  if (projects.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="padding:32px;text-align:center;color:var(--text3);font-size:13px">No projects in this category.</td></tr>`;
    return;
  }
  tbody.innerHTML = projects.map(p => projectTableRow(p, showDelete)).join('');
}

/* ─── ALL PROJECTS ───────────────────────────────────────────────────────────── */
function renderAllProjects() {
  const query = (document.getElementById('search-input')?.value || '').toLowerCase();
  // Completed projects only live in the Completed tab — exclude from All Projects
  let filtered = state.projects.filter(p => p.status !== 'done');
  if (state.currentFilter !== 'all') filtered = filtered.filter(p => p.status === state.currentFilter);
  if (query) filtered = filtered.filter(p =>
    p.name.toLowerCase().includes(query) ||
    (p.notes || '').toLowerCase().includes(query) ||
    (p.owner || '').toLowerCase().includes(query)
  );
  setText('all-count', filtered.length);
  renderTableView('all-table', filtered, true);
}

function setFilter(filter, el) {
  state.currentFilter = filter;
  document.querySelectorAll('[data-filter]').forEach(p => p.classList.remove('active'));
  if (el) el.classList.add('active');
  else {
    const target = document.querySelector(`[data-filter="${filter}"]`);
    if (target) target.classList.add('active');
  }
  renderAllProjects();
}

/* ─── BLOCKED TABLE ──────────────────────────────────────────────────────────── */
// renderTableView handles this

/* ─── COMPLETED TABLE ────────────────────────────────────────────────────────── */
function renderCompletedTable() {
  const done = state.projects.filter(p => p.status === 'done');
  const tbody = document.getElementById('completed-table');
  if (!tbody) return;
  if (done.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="padding:32px;text-align:center;color:var(--text3)">No completed projects yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = done.map(p => `
    <tr class="project-row done" onclick="openEditProjectModal(${p.id})">
      <td><div class="proj-name">${esc(p.name)}</div>${p.notes ? `<div class="proj-note">${esc(p.notes.substring(0,60))}</div>` : ''}</td>
      <td><span class="badge done">Done</span></td>
      <td><span class="date-cell">${formatDate(p.goal_date)}</span></td>
      <td><span class="date-cell">${formatDate(p.completed_date)}</span></td>
      <td>${ownerTag(p.owner)}</td>
      <td>
        <div class="progress-bar"><div class="progress-fill" style="width:${taskPercent(p.tasks)}%;background:var(--green)"></div></div>
        <div class="progress-label">${p.tasks || '0/0'}</div>
      </td>
      <td style="font-size:12px;color:var(--text3);max-width:160px">${esc((p.notes || '').substring(0,80))}</td>
    </tr>
  `).join('');
}

/* ─── PACKAGING VIEW ─────────────────────────────────────────────────────────── */
function renderPackaging() {
  const container = document.getElementById('packaging-list');
  if (!container) return;

  const projects = state.projects
    .filter(p => p.packaging_date && p.status !== 'done')
    .sort((a, b) => a.packaging_date.localeCompare(b.packaging_date));

  const noDate = state.projects.filter(p => !p.packaging_date && p.status !== 'done' && p.status !== 'on-deck');

  if (projects.length === 0 && noDate.length === 0) {
    container.innerHTML = `<div class="log-empty"><div class="log-empty-icon">📦</div>No packaging deadlines set.</div>`;
    return;
  }

  const cards = projects.map(p => {
    const days = daysUntil(p.packaging_date);
    const overdue = days < 0;
    const hot = days >= 0 && days <= 14;
    const soon = days >= 0 && days <= 30;

    let urgencyColor, urgencyBg, urgencyLabel;
    if (overdue)     { urgencyColor = 'var(--red)';    urgencyBg = 'var(--red-glow)';    urgencyLabel = `${Math.abs(days)}d OVERDUE`; }
    else if (hot)    { urgencyColor = 'var(--orange)'; urgencyBg = 'var(--orange-glow)'; urgencyLabel = `${days}d LEFT`; }
    else if (soon)   { urgencyColor = 'var(--yellow)'; urgencyBg = 'var(--yellow-glow)'; urgencyLabel = `${days}d LEFT`; }
    else             { urgencyColor = 'var(--tan)';    urgencyBg = 'var(--tan-glow)';    urgencyLabel = `${days}d`; }

    // ── Feature 5: Packaging checklist ──
    let cl = {};
    try { cl = JSON.parse(p.packaging_checklist || '{}'); } catch(e) {}
    const doneCount = PKG_STEPS.filter(s => cl[s.key]).length;
    const allDone = doneCount === PKG_STEPS.length;
    const checklistHtml = `
      <div class="pkg-checklist" onclick="event.stopPropagation()">
        ${PKG_STEPS.map(step => {
          const checked = !!cl[step.key];
          return `<label class="pkg-step${checked ? ' done' : ''}">
            <input type="checkbox" ${checked ? 'checked' : ''}
                   onchange="togglePkgStep(${p.id}, '${step.key}', this.checked)">
            <span>${step.label}</span>
          </label>`;
        }).join('')}
        <span class="pkg-step-progress">${doneCount}/${PKG_STEPS.length}${allDone ? ' ✓' : ''}</span>
      </div>`;

    return `
    <div class="pkg-card ${overdue ? 'pkg-overdue' : hot ? 'pkg-hot' : soon ? 'pkg-soon' : ''}"
         onclick="openEditProjectModal(${p.id})">
      <div class="pkg-countdown" style="color:${urgencyColor};background:${urgencyBg};border:1px solid ${urgencyColor}33">
        <div class="pkg-days">${overdue ? Math.abs(days) : days}</div>
        <div class="pkg-days-label">${overdue ? 'DAYS LATE' : 'DAYS OUT'}</div>
      </div>
      <div class="pkg-body">
        <div class="pkg-name">${esc(p.name)}</div>
        <div class="pkg-meta">
          <span class="badge ${p.status}">${p.status}</span>
          <span class="pkg-date">📦 ${formatDate(p.packaging_date)}</span>
          ${p.goal_date ? `<span class="pkg-date">🎯 Goal: ${formatDate(p.goal_date)}</span>` : ''}
          ${ownerTag(p.owner)}
        </div>
        ${p.notes ? `<div class="pkg-notes">${esc(p.notes.substring(0, 100))}${p.notes.length > 100 ? '…' : ''}</div>` : ''}
        ${checklistHtml}
      </div>
      <div class="pkg-urgency-bar" style="background:${urgencyColor}">${urgencyLabel}</div>
    </div>`;
  }).join('');

  // ── Feature 4: Inline packaging date setter for projects missing a date ──
  let missingHtml = '';
  if (noDate.length > 0) {
    missingHtml = `
    <div style="margin-top:32px">
      <div class="section-header">
        <div class="section-title">No Packaging Date Set</div>
        <div class="section-count">${noDate.length} project${noDate.length !== 1 ? 's' : ''} — set dates inline below</div>
      </div>
      <table class="project-table">
        <thead><tr><th>Project</th><th>Status</th><th>Owner</th><th>Goal Date</th><th>Set Pkg Date</th></tr></thead>
        <tbody>
          ${noDate.map(p => `
          <tr class="project-row ${p.status}" onclick="openEditProjectModal(${p.id})">
            <td><div class="proj-name">${esc(p.name)}</div></td>
            <td><span class="badge ${p.status}">${p.status}</span></td>
            <td>${ownerTag(p.owner)}</td>
            <td><span class="date-cell">${formatDate(p.goal_date)}</span></td>
            <td onclick="event.stopPropagation()">
              <input type="date" class="pkg-date-input"
                     onchange="setPackagingDateInline(${p.id}, this.value)"
                     title="Set packaging deadline">
            </td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
  }

  container.innerHTML = `<div class="pkg-grid">${cards}</div>${missingHtml}`;
}

/* ─── KANBAN ─────────────────────────────────────────────────────────────────── */
function renderKanban() {
  const cols = [
    { key: 'critical', label: 'Critical', cls: 'col-critical' },
    { key: 'urgent', label: 'Urgent', cls: 'col-urgent' },
    { key: 'upcoming', label: 'Upcoming', cls: 'col-upcoming' },
    { key: 'on-deck', label: 'On Deck', cls: 'col-on-deck' },
  ];
  const board = document.getElementById('kanban-board');
  if (!board) return;
  board.innerHTML = cols.map(col => {
    const cards = state.projects.filter(p => p.status === col.key);
    return `
    <div class="kanban-col ${col.cls}">
      <div class="kanban-header">
        <div class="kanban-title">${col.label}</div>
        <div class="kanban-count">${cards.length}</div>
      </div>
      <div class="kanban-cards">
        ${cards.length === 0 ? `<div style="color:var(--text3);font-size:11px;text-align:center;padding:16px 0">No projects</div>` : ''}
        ${cards.map(p => {
          const safeName  = esc(p.name).replace(/'/g,"&#39;");
          const taskPct   = taskPercent(p.tasks);
          const staleMap  = buildStaleMap();
          const stale     = isStale(p.id, staleMap);
          const latestLog = state.updates.find(u =>
            (u.project_id != null && Number(u.project_id) === Number(p.id)) ||
            (u.project_name && u.project_name.trim().toLowerCase() === p.name.trim().toLowerCase())
          );
          const logSnip   = latestLog?.note ? latestLog.note.substring(0, 72) + (latestLog.note.length > 72 ? '…' : '') : null;
          return `
          <div class="kanban-card ${stale ? 'kanban-card-stale' : ''}" onclick="openEditProjectModal(${p.id})">
            <div class="kanban-card-name">${esc(p.name)}${stale ? '<span class="stale-badge" title="No update in 7+ days">stale</span>' : ''}</div>
            ${logSnip
              ? `<div class="kanban-card-meta kanban-latest-log">${esc(logSnip)}</div>`
              : `<div class="kanban-card-meta kanban-no-log">No progress logged yet</div>`}
            ${taskPct > 0 ? `<div class="kanban-card-progress"><div class="kanban-progress-fill" style="width:${taskPct}%"></div></div>` : ''}
            <div class="kanban-card-footer">
              <div class="kanban-card-date" onclick="event.stopPropagation()">
                ${ownerTagSmall(p.owner)}
                <span class="kanban-date-wrap">🎯 <input type="date" class="kanban-inline-date" value="${p.goal_date || ''}" placeholder="Goal" onchange="quickSaveDate(${p.id},'goal_date',this.value)" title="Goal date"></span>
                ${p.packaging_date ? `<span class="kanban-date-wrap">📦 <input type="date" class="kanban-inline-date" value="${p.packaging_date || ''}" onchange="quickSaveDate(${p.id},'packaging_date',this.value)" title="Packaging date"></span>` : ''}
              </div>
              <div style="display:flex;gap:6px">
                <button class="kanban-ideas-btn" onclick="event.stopPropagation(); showIdeasPopup(${p.id}, '${safeName}')">💡 Ideas</button>
                <button class="kanban-log-btn" onclick="event.stopPropagation(); showNotesPopup(${p.id}, '${safeName}')">📋 Progress Log</button>
              </div>
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>`;
  }).join('');
}

/* ─── TIMELINE ───────────────────────────────────────────────────────────────── */
function renderTimeline() {
  const container = document.getElementById('timeline-container');
  if (!container) return;

  const projects = state.projects.filter(p => p.status !== 'done' && (p.goal_date || p.packaging_date));
  if (projects.length === 0) {
    container.innerHTML = `<div class="log-empty"><div class="log-empty-icon">📅</div>No projects with dates to display.</div>`;
    return;
  }

  const allDates = projects.flatMap(p => [p.packaging_date, p.goal_date].filter(Boolean).map(d => new Date(d + 'T00:00:00')));
  const minDate = new Date(Math.min(...allDates));
  const maxDate = new Date(Math.max(...allDates));
  minDate.setDate(minDate.getDate() - 7);
  maxDate.setDate(maxDate.getDate() + 14);
  const span = maxDate - minDate;

  const toPercent = (d) => {
    if (!d) return null;
    return Math.min(100, Math.max(0, ((new Date(d + 'T00:00:00') - minDate) / span) * 100));
  };

  const statusBgMap = {
    critical: 'rgba(232,68,68,0.75)', urgent: 'rgba(232,98,26,0.75)',
    blocked: 'rgba(155,74,232,0.75)', upcoming: 'rgba(232,184,74,0.75)',
    ready: 'rgba(74,158,232,0.75)',
  };

  const today = toPercent(new Date().toISOString().split('T')[0]);

  container.innerHTML = `
    <div style="position:relative;margin-bottom:20px">
      <div class="timeline-header">
        <div class="timeline-name-col">Project</div>
        <div class="timeline-track-col">
          ${buildTimelineAxisLabels(minDate, maxDate)}
        </div>
        <div class="timeline-date">Goal</div>
      </div>
      <div style="position:relative">
        ${projects.map(p => {
          const packPct = toPercent(p.packaging_date);
          const goalPct = toPercent(p.goal_date);
          let left = packPct, width = 0;
          if (packPct !== null && goalPct !== null) { left = packPct; width = goalPct - packPct; }
          else if (goalPct !== null) { left = Math.max(0, goalPct - 5); width = 5; }
          else if (packPct !== null) { left = packPct; width = 5; }

          const bg = statusBgMap[p.status] || 'rgba(150,150,150,0.5)';
          return `
          <div class="timeline-row" onclick="openEditProjectModal(${p.id})" style="cursor:pointer">
            <div class="timeline-name">${esc(p.name)}</div>
            <div class="timeline-track">
              ${today !== null ? `<div style="position:absolute;top:0;bottom:0;left:${today}%;width:1px;background:var(--orange);opacity:0.6;z-index:2"></div>` : ''}
              ${width > 0 ? `<div class="timeline-bar" style="left:${left}%;width:${width}%;background:${bg}">${p.name.substring(0, 18)}</div>` : ''}
            </div>
            <div class="timeline-date" style="font-size:10px">${formatDate(p.goal_date)}</div>
          </div>`;
        }).join('')}
      </div>
    </div>`;
}

function buildTimelineAxisLabels(minDate, maxDate) {
  const labels = [];
  const span = maxDate - minDate;
  const d = new Date(minDate);
  while (d <= maxDate) {
    const pct = ((d - minDate) / span) * 100;
    labels.push(`<span style="position:absolute;left:${pct}%;font-size:9px;color:var(--text3);font-family:'JetBrains Mono',monospace;transform:translateX(-50%)">${d.toLocaleDateString('en-US',{month:'short',day:'numeric'})}</span>`);
    d.setDate(d.getDate() + Math.max(7, Math.round(span / 86400000 / 6)));
  }
  return `<div style="position:relative;height:16px">${labels.join('')}</div>`;
}

/* ─── INSIGHTS ───────────────────────────────────────────────────────────────── */
function renderInsights() {
  const grid = document.getElementById('insights-grid');
  if (!grid) return;
  const p = state.projects;
  const active = p.filter(x => x.status !== 'done');
  const noOwner = active.filter(x => !x.owner || x.owner === 'Unassigned').length;
  const overdue = active.filter(x => x.goal_date && new Date(x.goal_date + 'T00:00:00') < new Date()).length;
  const untracked = active.filter(x => x.tasks === '0/0' || !x.tasks).length;
  const owners = ['Tom', 'Emma', 'David', 'Tori'];
  const ownerLoads = owners.map(o => ({ o, c: active.filter(x => x.owner === o).length })).sort((a,b) => b.c - a.c);
  const packSoon = active.filter(x => {
    if (!x.packaging_date) return false;
    const d = daysUntil(x.packaging_date);
    return d !== null && d >= 0 && d <= 14;
  }).length;

  const cards = [
    {
      icon: '👤',
      title: 'Ownership Gaps',
      body: `<span class="insight-highlight">${noOwner} active project${noOwner !== 1 ? 's' : ''}</span> have no owner assigned. Without an owner, nothing moves. Top priority: assign someone to each critical and urgent item.`,
    },
    {
      icon: '⚠️',
      title: 'Overdue Projects',
      body: `<span class="insight-highlight">${overdue} project${overdue !== 1 ? 's' : ''}</span> have missed their goal date. These need an updated timeline or immediate escalation. Don't let these drift.`,
    },
    {
      icon: '📦',
      title: 'Packaging Deadlines This Week',
      body: `<span class="insight-highlight">${packSoon} project${packSoon !== 1 ? 's' : ''}</span> have packaging deadlines in the next 14 days. Review these immediately — packaging is the final blocker before launch.`,
    },
    {
      icon: '📊',
      title: 'Untracked Work',
      body: `<span class="insight-highlight">${untracked} active project${untracked !== 1 ? 's' : ''}</span> have no tasks tracked (0/0). Add task counts so the team can measure progress and know what "done" looks like.`,
    },
    {
      icon: '👥',
      title: 'Team Load Distribution',
      body: `${ownerLoads.map(o => `<span class="insight-highlight">${o.o}</span>: ${o.c} project${o.c !== 1 ? 's' : ''}`).join(' · ')}. ${ownerLoads[0]?.c > (ownerLoads[ownerLoads.length - 1]?.c + 3) ? 'Load is imbalanced — consider redistributing.' : 'Load looks relatively balanced.'}`,
    },
  ];

  grid.innerHTML = cards.map(c => `
    <div class="insight-card">
      <div class="insight-icon">${c.icon}</div>
      <div class="insight-title">${c.title}</div>
      <div class="insight-body">${c.body}</div>
    </div>
  `).join('');
}

/* ─── UPDATE PANEL ───────────────────────────────────────────────────────────── */
function renderUpdateProjectDropdown() {
  const sel = document.getElementById('update-project');
  if (!sel) return;
  const current = sel.value;
  const active = state.projects.filter(p => p.status !== 'done');
  sel.innerHTML = `<option value="">— Select Project —</option>` +
    active.map(p => `<option value="${p.id}" ${String(p.id) === current ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
}

function onUpdateProjectChange() {
  const sel = document.getElementById('update-project');
  if (!sel || !sel.value) return;
  const p = state.projects.find(x => x.id === parseInt(sel.value));
  if (!p) return;
  const statusSel = document.getElementById('update-status');
  const ownerSel = document.getElementById('update-owner');
  const taskInput = document.getElementById('update-tasks');
  if (statusSel) statusSel.value = '';
  if (ownerSel) ownerSel.value = '';
  if (taskInput) taskInput.value = '';
}

function applyChip(status, note) {
  const statusSel = document.getElementById('update-status');
  const noteTA = document.getElementById('update-note');
  if (statusSel) statusSel.value = status;
  if (noteTA) noteTA.value = note;
  noteTA?.focus();
}

async function logUpdate() {
  const project_id = parseInt(document.getElementById('update-project')?.value);
  const status = document.getElementById('update-status')?.value;
  const owner = document.getElementById('update-owner')?.value;
  const tasks = document.getElementById('update-tasks')?.value;
  const note = document.getElementById('update-note')?.value?.trim();

  if (!project_id) { showToast('Select a project first', true); return; }
  if (!note && !status && !owner && !tasks) { showToast('Add a note or change a field', true); return; }

  try {
    const res = await fetch('/api/updates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_id, status, owner, tasks, note }),
    });
    if (!res.ok) throw new Error('Save failed');
    showToast('✓ Update logged');
    document.getElementById('update-project').value = '';
    document.getElementById('update-status').value = '';
    document.getElementById('update-owner').value = '';
    document.getElementById('update-tasks').value = '';
    document.getElementById('update-note').value = '';
    await loadAll();
  } catch (e) { showToast('Failed to log update', true); }
}

/* ─── SHARED LOG ENTRY RENDERER ──────────────────────────────────────────────── */
function renderLogEntry(u, context = 'activity') {
  const isPopup = context === 'popup';
  return `
  <div class="log-entry-wrap ${isPopup ? 'notes-popup-entry' : 'activity-entry'}" id="log-entry-${u.id}">
    ${!isPopup ? `<div class="entry-badge">${statusEmoji(u.status)}</div>` : ''}
    <div class="entry-body" style="flex:1;min-width:0">
      ${!isPopup ? `<div class="entry-project">${esc(u.project_name || '—')}</div>` : ''}
      <div class="log-entry-text" id="log-text-${u.id}">${esc(u.note || '—')}</div>
      <div class="entry-meta log-entry-meta">
        ${u.owner ? `${esc(u.owner)} · ` : ''}
        ${u.status ? `<span class="badge ${u.status}" style="font-size:8px;padding:1px 6px">${u.status}</span> · ` : ''}
        ${u.tasks ? `${esc(u.tasks)} tasks · ` : ''}
        ${formatDateTime(u.created_at)}
      </div>
    </div>
    <div class="log-entry-actions">
      <button class="entry-edit" onclick="startEditLog(${u.id}, '${esc(u.note || '').replace(/'/g,"&#39;").replace(/\n/g,'&#10;')}')" title="Edit">✏</button>
      <button class="entry-delete" onclick="deleteUpdate(${u.id})" title="Delete">×</button>
    </div>
  </div>`;
}

/* ─── ACTIVITY LOG ───────────────────────────────────────────────────────────── */
function renderActivityLog() {
  const container = document.getElementById('activity-log');
  if (!container) return;
  setText('activity-count', `${state.updates.length} entries`);
  if (state.updates.length === 0) {
    container.innerHTML = `<div class="log-empty"><div class="log-empty-icon">📋</div>No updates yet. Log your first update above.</div>`;
    return;
  }
  container.innerHTML = state.updates.slice(0, 30).map(u => renderLogEntry(u, 'activity')).join('');
}

async function deleteUpdate(id) {
  await fetch(`/api/updates/${id}`, { method: 'DELETE' });
  await loadUpdates();
  renderAll();
  // Refresh popup if open
  const popup = document.getElementById('notes-popup-overlay');
  if (popup?.classList.contains('open')) {
    const title = document.getElementById('notes-popup-title').textContent;
    const p = state.projects.find(x => x.name === title);
    if (p) showNotesPopup(p.id, p.name);
  }
}

/* ─── EDIT A LOG ENTRY ───────────────────────────────────────────────────────── */
function startEditLog(id, currentNote) {
  const textEl = document.getElementById(`log-text-${id}`);
  if (!textEl) return;
  const decoded = currentNote.replace(/&#39;/g,"'").replace(/&#10;/g,'\n').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"');
  textEl.outerHTML = `
    <textarea class="log-edit-textarea" id="log-edit-${id}">${decoded}</textarea>
    <div class="log-edit-actions">
      <button class="btn-primary" style="font-size:11px;padding:5px 14px" onclick="saveEditLog(${id})">Save</button>
      <button class="btn-secondary" style="font-size:11px;padding:5px 10px" onclick="cancelEditLog(${id}, '${esc(decoded).replace(/'/g,"&#39;")}')">Cancel</button>
    </div>`;
  document.getElementById(`log-edit-${id}`)?.focus();
}

async function saveEditLog(id) {
  const textarea = document.getElementById(`log-edit-${id}`);
  const note = textarea?.value?.trim();
  if (!note) { showToast('Entry cannot be empty', true); return; }
  try {
    await fetch(`/api/updates/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note }),
    });
    showToast('✓ Log entry updated');
    await loadUpdates();
    renderAll();
    const popup = document.getElementById('notes-popup-overlay');
    if (popup?.classList.contains('open')) {
      const title = document.getElementById('notes-popup-title').textContent;
      const p = state.projects.find(x => x.name === title);
      if (p) showNotesPopup(p.id, p.name);
    }
  } catch(e) { showToast('Failed to save', true); }
}

function cancelEditLog(id, originalNote) {
  const editArea = document.getElementById(`log-edit-${id}`);
  if (!editArea) return;
  const decoded = originalNote.replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
  editArea.closest('.log-edit-actions') && editArea.closest('.log-edit-actions').remove();
  const wrap = document.getElementById(`log-entry-${id}`);
  const actionsDiv = wrap?.querySelector('.log-edit-actions');
  if (actionsDiv) actionsDiv.remove();
  // Re-render cleanly
  const parent = editArea?.parentElement;
  if (parent) {
    const textDiv = document.createElement('div');
    textDiv.className = 'log-entry-text';
    textDiv.id = `log-text-${id}`;
    textDiv.textContent = decoded;
    editArea.replaceWith(textDiv);
  }
}

/* ─── TEAM VIEW ──────────────────────────────────────────────────────────────── */
function renderTeam() {
  const grid = document.getElementById('team-grid');
  if (!grid) return;
  const owners = ['Josh Bowmar', 'Tom Gu', 'Emma Fish', 'David', 'Tori', 'Unassigned'];

  grid.innerHTML = owners.map(owner => {
    const projects = state.projects.filter(p => (p.owner || 'Unassigned') === owner && p.status !== 'done');
    if (projects.length === 0 && owner === 'Unassigned') return '';
    const color = OWNER_COLORS[owner] || '#888';
    return `
    <div class="team-section">
      <div class="team-header">
        <div class="team-avatar" style="background:${color}">${owner[0]}</div>
        <div class="team-name">${owner}</div>
        <div class="team-count">${projects.length} active</div>
      </div>
      ${projects.length === 0 ? `<div style="color:var(--text3);font-size:13px;padding:12px 0">No active projects assigned.</div>` : ''}
      <table class="project-table">
        <tbody>
          ${projects.map(p => `
          <tr class="project-row ${p.status}" onclick="openEditProjectModal(${p.id})">
            <td style="border-left-width:3px">
              <div class="proj-name">${esc(p.name)}</div>
              ${p.notes ? `<div class="proj-note">${esc(p.notes.substring(0,70))}</div>` : ''}
            </td>
            <td><span class="badge ${p.status}">${p.status}</span></td>
            <td><span class="date-cell ${daysUntil(p.goal_date) !== null && daysUntil(p.goal_date) < 0 ? 'overdue' : ''}">${formatDate(p.goal_date)}</span></td>
            <td style="font-size:12px;color:var(--text3)">${p.tasks || '—'}</td>
          </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;
  }).join('');
}

/* ─── EMAIL INBOX ────────────────────────────────────────────────────────────── */
function setEmailFilter(filter, el) {
  state.emailFilter = filter;
  document.querySelectorAll('[data-email-filter]').forEach(p => p.classList.remove('active'));
  if (el) el.classList.add('active');
  renderEmailList();
}

function renderEmailList() {
  const container = document.getElementById('email-list');
  if (!container) return;

  let emails = state.emails;
  if (state.emailFilter === 'pending') emails = emails.filter(e => e.review_status === 'pending');
  else if (state.emailFilter === 'confirmed') emails = emails.filter(e => e.review_status === 'confirmed' || e.review_status === 'auto_confirmed');
  else if (state.emailFilter === 'dismissed') emails = emails.filter(e => e.review_status === 'dismissed');

  if (emails.length === 0) {
    container.innerHTML = `<div class="log-empty"><div class="log-empty-icon">📧</div>${state.emailFilter === 'pending' ? 'No emails pending review. Great!' : 'No emails in this category.'}</div>`;
    return;
  }

  container.innerHTML = emails.map(e => {
    const isPending = e.review_status === 'pending';
    const isConfirmed = e.review_status === 'confirmed' || e.review_status === 'auto_confirmed';
    const confClass = e.confidence === 'high' ? 'confidence-high' : e.confidence === 'low' ? 'confidence-low' : 'confidence-none';
    return `
    <div class="email-card ${confClass} ${isConfirmed ? 'confirmed' : ''} ${e.review_status === 'dismissed' ? 'dismissed' : ''}">
      <div class="email-meta">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
          <div class="email-sender">${esc(e.sender_name || e.sender_email)}</div>
          <span class="email-source">${e.source === 'gmail' ? '📧 Gmail' : '📧 Outlook'}</span>
          ${e.confidence === 'high' ? '<span style="font-size:9px;color:var(--green);font-weight:700;letter-spacing:1px">AUTO-MATCHED</span>' : ''}
          ${e.confidence === 'low' ? '<span style="font-size:9px;color:var(--yellow);font-weight:700;letter-spacing:1px">NEEDS REVIEW</span>' : ''}
        </div>
        <div class="email-subject">${esc(e.subject)}</div>
        ${e.extracted_note ? `<div class="email-note">${esc(e.extracted_note)}</div>` : ''}
        ${e.matched_project_name ? `<div class="email-project">→ ${esc(e.matched_project_name)}</div>` : '<div style="font-size:11px;color:var(--text3)">No project match found</div>'}
        <div style="font-size:10px;color:var(--text3);margin-top:4px;font-family:\'JetBrains Mono\',monospace">${formatDateTime(e.created_at)}</div>
      </div>
      <div class="email-actions">
        ${isPending ? `
          <button class="btn-confirm" onclick="confirmEmail(${e.id})">✓ Confirm</button>
          <button class="btn-dismiss" onclick="dismissEmail(${e.id})">✕</button>
        ` : `<span style="font-size:11px;color:var(--text3)">${isConfirmed ? '✓ Logged' : '✕ Dismissed'}</span>`}
      </div>
    </div>`;
  }).join('');
}

async function confirmEmail(id) {
  await fetch(`/api/emails/${id}/confirm`, { method: 'POST' });
  showToast('✓ Email confirmed and logged to activity');
  await loadAll();
}

async function dismissEmail(id) {
  await fetch(`/api/emails/${id}/dismiss`, { method: 'POST' });
  await loadEmails();
  renderEmailList();
}

/* ─── WEEKLY REPORT ──────────────────────────────────────────────────────────── */
async function loadWeeklyReport() {
  const btn = document.getElementById('report-refresh-btn');
  const container = document.getElementById('weekly-report-content');
  if (btn) btn.disabled = true;
  if (container) container.innerHTML = `<div style="color:var(--text3);font-size:13px;padding:40px 0;text-align:center">Generating…</div>`;
  try {
    const res = await fetch('/api/reports/weekly');
    const data = await res.json();
    renderWeeklyReport(data);
    const sub = document.getElementById('report-generated-at');
    if (sub) sub.textContent = `Generated ${new Date(data.generated_at).toLocaleString('en-US', { weekday:'short', month:'short', day:'numeric', hour:'numeric', minute:'2-digit' })}`;
  } catch(e) {
    if (container) container.innerHTML = `<div style="color:var(--red);padding:24px">Failed to load report: ${e.message}</div>`;
  }
  if (btn) btn.disabled = false;
}

function renderWeeklyReport(data) {
  const container = document.getElementById('weekly-report-content');
  if (!container) return;
  const { projects, stats, emails } = data;

  // Stats row
  const statsHtml = `
    <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:10px;margin-bottom:28px">
      ${[
        { label:'Critical', val: stats.critical, color:'var(--red)' },
        { label:'Urgent',   val: stats.urgent,   color:'var(--orange)' },
        { label:'Upcoming', val: stats.upcoming,  color:'var(--yellow)' },
        { label:'On Deck',  val: stats.on_deck,   color:'var(--blue)' },
        { label:'Total',    val: stats.total,     color:'var(--flo)' },
        { label:'Done',     val: stats.done,      color:'var(--green)' },
      ].map(s => `
        <div style="background:var(--surface);border:1px solid var(--border);border-top:2px solid ${s.color};border-radius:4px;padding:16px;text-align:center">
          <div style="font-size:32px;font-weight:900;color:${s.color};line-height:1;font-family:'JetBrains Mono',monospace">${s.val}</div>
          <div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:var(--text3);margin-top:6px">${s.label}</div>
        </div>
      `).join('')}
    </div>`;

  // Projects table
  const projRows = projects.map((p, i) => {
    const goalDays = daysUntil(p.goal_date);
    const overdue = goalDays !== null && goalDays < 0;
    let alert = '';
    if (overdue) alert = `<span style="color:var(--red);font-size:11px;font-weight:700">⚠ OVERDUE</span>`;
    else if (goalDays !== null && goalDays <= 14) alert = `<span style="color:var(--yellow);font-size:11px;font-weight:700">${goalDays}d left</span>`;
    else if (daysUntil(p.packaging_date) !== null && daysUntil(p.packaging_date) <= 7) alert = `<span style="color:var(--orange);font-size:11px;font-weight:700">PKG soon</span>`;
    return `
    <tr class="project-row ${p.status}" onclick="openEditProjectModal(${p.id})">
      <td style="width:32px;color:var(--text3);font-family:'JetBrains Mono',monospace;font-size:12px">${String(i+1).padStart(2,'0')}</td>
      <td>
        <div class="proj-name">${esc(p.name)}</div>
        ${p.latest_note ? `<div class="proj-note">${esc(p.latest_note.substring(0,80))}</div>` : ''}
      </td>
      <td><span class="badge ${p.status}">${p.status}</span></td>
      <td><span class="date-cell ${overdue ? 'overdue' : ''}">${formatDate(p.goal_date)}</span></td>
      <td><span class="date-cell">${formatDate(p.packaging_date)}</span></td>
      <td>${ownerTag(p.owner)}</td>
      <td>${alert}</td>
    </tr>`;
  }).join('');

  const projHtml = `
    <div style="margin-bottom:12px;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:var(--flo)">⚡ Top Priority Projects</div>
    <table class="project-table" style="margin-bottom:32px">
      <thead><tr>
        <th>#</th><th>Project</th><th>Status</th><th>Goal</th><th>Pkg Due</th><th>Owner</th><th>Alert</th>
      </tr></thead>
      <tbody>${projRows}</tbody>
    </table>`;

  container.innerHTML = statsHtml + projHtml;
}

async function pollEmails() {
  const btn = document.getElementById('poll-btn');
  const status = document.getElementById('poll-status');
  if (btn) btn.disabled = true;
  if (status) status.textContent = 'Polling...';
  try {
    await fetch('/api/emails/poll', { method: 'POST' });
    await loadEmails();
    renderEmailList();
    updateNavBadges();
    if (status) status.textContent = 'Done ✓';
  } catch (e) {
    if (status) status.textContent = 'Error';
  }
  if (btn) btn.disabled = false;
  setTimeout(() => { if (status) status.textContent = ''; }, 3000);
}

/* ─── PROJECT MODAL ──────────────────────────────────────────────────────────── */
function openNewProjectModal() {
  state.modalProjectId = null;
  document.getElementById('proj-new-form').style.display = '';
  document.getElementById('proj-sheet').style.display = 'none';
  document.getElementById('modal-name').value = '';
  document.getElementById('modal-status').value = 'on-deck';
  document.getElementById('modal-owner').value = 'Unassigned';
  document.getElementById('modal-goal-date').value = '';
  document.getElementById('modal-packaging-date').value = '';
  document.getElementById('modal-notes').value = '';
  document.getElementById('project-modal').classList.add('open');
  document.getElementById('modal-name').focus();
}

function openEditProjectModal(id) {
  const p = state.projects.find(x => x.id === id);
  if (!p) return;
  state.modalProjectId = id;
  state.modalProjectName = p.name;
  document.getElementById('proj-new-form').style.display = 'none';
  document.getElementById('proj-sheet').style.display = '';
  document.getElementById('modal-project-id').value = p.id;
  // Header
  const badge = document.getElementById('sheet-status-badge');
  badge.value = p.status;
  styleStatusBadge(badge);
  document.getElementById('sheet-name-heading').value = p.name;
  // Meta strip
  document.getElementById('sheet-owner').value = p.owner || 'Unassigned';
  document.getElementById('sheet-goal-date').value = p.goal_date || '';
  document.getElementById('sheet-pkg-date').value = p.packaging_date || '';
  document.getElementById('sheet-notes').value = p.notes || '';
  // Clear inputs
  document.getElementById('modal-quick-note').value = '';
  document.getElementById('modal-idea-input').value = '';
  document.getElementById('modal-task-list').innerHTML = `<div style="color:var(--text3);font-size:12px;padding:12px 0">Loading tasks…</div>`;
  document.getElementById('modal-notes-history').innerHTML = '';
  document.getElementById('modal-ideas-list').innerHTML = '';
  // Reset to Tasks tab
  switchProjTab('tasks', document.querySelector('.proj-tab[data-tab="tasks"]'));
  // Stat strip
  renderSheetStats(p);
  document.getElementById('project-modal').classList.add('open');
  loadModalTasks(id);
  loadModalNotes(id);
  loadModalIdeas(id);
  loadModalProjActions(id);
}

/* ─── PROJECT SHEET HELPERS ──────────────────────────────────────────────────── */
function styleStatusBadge(select) {
  select.className = `proj-status-badge proj-status-${select.value}`;
}

function switchProjTab(tab, el) {
  document.querySelectorAll('.proj-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.proj-tab-panel').forEach(p => p.classList.remove('active'));
  if (el) el.classList.add('active');
  else {
    const btn = document.querySelector(`.proj-tab[data-tab="${tab}"]`);
    if (btn) btn.classList.add('active');
  }
  const panel = document.getElementById(`proj-panel-${tab}`);
  if (panel) panel.classList.add('active');
}

function renderSheetStats(p) {
  const container = document.getElementById('proj-stat-strip');
  if (!container) return;
  if (!p) {
    p = state.projects.find(x => x.id === state.modalProjectId);
  }
  if (!p) return;

  // Tasks — use live count from rendered list if available, else from state
  const taskItems = document.querySelectorAll('#modal-task-list .modal-task-item');
  let done, total;
  if (taskItems.length > 0) {
    total = taskItems.length;
    done  = document.querySelectorAll('#modal-task-list .modal-task-check:checked').length;
  } else {
    const parts = (p.tasks || '0/0').split('/');
    done  = parseInt(parts[0]) || 0;
    total = parseInt(parts[1]) || 0;
  }
  const taskPct = total > 0 ? Math.round((done / total) * 100) : 0;

  // Days to goal
  let goalHTML = '<span style="color:var(--text3)">—</span>';
  if (p.goal_date) {
    const days = Math.ceil((new Date(p.goal_date + 'T00:00:00') - new Date()) / 86400000);
    if (days < 0)      goalHTML = `<span style="color:var(--red)">${Math.abs(days)}d overdue</span>`;
    else if (days === 0) goalHTML = `<span style="color:var(--orange)">Due today</span>`;
    else if (days <= 7)  goalHTML = `<span style="color:var(--yellow)">${days}d</span>`;
    else                 goalHTML = `<span>${days}d</span>`;
  }

  // Days to packaging
  let pkgHTML = '<span style="color:var(--text3)">—</span>';
  if (p.packaging_date) {
    const days = Math.ceil((new Date(p.packaging_date + 'T00:00:00') - new Date()) / 86400000);
    if (days < 0)      pkgHTML = `<span style="color:var(--red)">${Math.abs(days)}d overdue</span>`;
    else if (days === 0) pkgHTML = `<span style="color:var(--orange)">Due today</span>`;
    else if (days <= 14) pkgHTML = `<span style="color:var(--yellow)">${days}d</span>`;
    else                 pkgHTML = `<span>${days}d</span>`;
  }

  container.innerHTML = `
    <div class="proj-stat-card">
      <div class="proj-stat-num">${done}<span class="proj-stat-denom">/${total}</span></div>
      <div class="proj-stat-label">Tasks Complete</div>
      <div class="proj-stat-bar"><div class="proj-stat-fill" style="width:${taskPct}%"></div></div>
    </div>
    <div class="proj-stat-card">
      <div class="proj-stat-num">${goalHTML}</div>
      <div class="proj-stat-label">Days to Goal</div>
    </div>
    <div class="proj-stat-card">
      <div class="proj-stat-num">${pkgHTML}</div>
      <div class="proj-stat-label">Days to Packaging</div>
    </div>
  `;
}

async function autoSaveField(field, value) {
  const id = state.modalProjectId;
  if (!id) return;
  try {
    await fetch(`/api/projects/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: value }),
    });
    const p = state.projects.find(x => x.id === id);
    if (p) p[field] = value;
    renderAll();
  } catch(e) { showToast('Save failed', true); }
}

/* ─── WEEK CLOSE ─────────────────────────────────────────────────────────────── */
let weekCloseGenerated = false;

async function generateWeekClose(force = false) {
  if (weekCloseGenerated && !force) return;
  const loading = document.getElementById('week-close-loading');
  const content = document.getElementById('week-close-content');
  const empty   = document.getElementById('week-close-empty');
  const refresh = document.getElementById('week-close-refresh-btn');
  if (loading) loading.style.display = 'flex';
  if (content) content.style.display = 'none';
  if (empty)   empty.style.display   = 'none';
  if (refresh) { refresh.disabled = true; refresh.textContent = '…'; }

  try {
    const res  = await fetch('/api/week-close', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    document.getElementById('wc-wins').innerHTML   = (data.wins  ||[]).map(w=>`<div class="wc-item">✓ ${esc(w)}</div>`).join('') || '<div class="wc-none">Nothing logged this week.</div>';
    document.getElementById('wc-stuck').innerHTML  = (data.stuck ||[]).map(s=>`<div class="wc-item wc-item-stuck">⚠ ${esc(s)}</div>`).join('') || '<div class="wc-none">Nothing stuck — good week.</div>';
    document.getElementById('wc-honest').innerHTML = `<div class="wc-honest-text">${esc(data.honest_take || '—')}</div>`;
    document.getElementById('wc-action').innerHTML = `<div class="wc-action-text">${esc(data.action_to_close || '—')}</div>`;
    document.getElementById('wc-next').innerHTML   = (data.next_week||[]).map((n,i)=>`<div class="wc-priority"><span class="wc-num">${i+1}</span>${esc(n)}</div>`).join('');

    if (content) content.style.display = 'grid';
    weekCloseGenerated = true;
  } catch(e) {
    if (empty) { empty.textContent = 'Failed to generate — try again.'; empty.style.display = 'flex'; }
  } finally {
    if (loading) loading.style.display = 'none';
    if (refresh) { refresh.disabled = false; refresh.textContent = '↻ Refresh'; }
  }
}

/* ─── MODAL PROJECT ACTION ITEMS ─────────────────────────────────────────────── */

async function loadModalProjActions(projectId) {
  const res     = await fetch(`/api/action-items?project_id=${projectId}`);
  const items   = await res.json();
  const container = document.getElementById('modal-proj-actions');
  if (!container) return;
  const open = items.filter(i => !i.done);
  if (!open.length) { container.innerHTML = ''; return; }
  container.innerHTML = open.map(item => `
    <div class="modal-proj-action-row ${item.priority==='high'?'modal-proj-action-high':''}">
      <button class="action-check ${item.done?'checked':''}" onclick="toggleModalProjAction(${item.id},${!item.done},${projectId})">○</button>
      <span class="modal-proj-action-text">${esc(item.text)}</span>
      ${item.priority==='high'?'<span class="modal-proj-action-badge">HIGH</span>':''}
    </div>`).join('');
}

async function toggleModalProjAction(id, done, projectId) {
  await fetch(`/api/action-items/${id}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ done }) });
  await loadModalProjActions(projectId);
  await loadActionItems();
}

async function addModalProjAction() {
  const input  = document.getElementById('modal-proj-action-input');
  const text   = input?.value?.trim();
  const projId = state.modalProjectId;
  const projName = state.modalProjectName || '';
  if (!text || !projId) { showToast('Type an action item first', true); return; }
  await fetch('/api/action-items', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, project_id: projId, project_name: projName })
  });
  input.value = '';
  await loadModalProjActions(projId);
  await loadActionItems();
  showToast('📌 Action item added');
}

/* ─── MODAL TASKS ────────────────────────────────────────────────────────────── */
async function loadModalTasks(projectId) {
  try {
    const res = await fetch(`/api/projects/${projectId}/tasks`);
    const tasks = await res.json();
    renderModalTasks(tasks);
  } catch(e) { console.error('loadModalTasks:', e); }
}

function renderModalTasks(tasks) {
  const list = document.getElementById('modal-task-list');
  if (!list) return;
  const done = tasks.filter(t => t.done).length;
  const total = tasks.length;
  const hiddenTasks = document.getElementById('modal-tasks');
  if (hiddenTasks) hiddenTasks.value = total > 0 ? `${done}/${total}` : '0/0';
  if (tasks.length === 0) {
    list.innerHTML = `<div style="color:var(--text3);font-size:12px;padding:8px 0">No tasks yet — add one below.</div>`;
    return;
  }
  list.innerHTML = tasks.map(t => `
    <div class="modal-task-item" id="modal-task-${t.id}">
      <label class="modal-task-label">
        <input type="checkbox" class="modal-task-check" ${t.done ? 'checked' : ''} onchange="toggleModalTask(${t.id}, this.checked)">
        <div class="modal-task-body">
          <span class="modal-task-title ${t.done ? 'task-done' : ''}">${esc(t.title)}</span>
          ${t.note ? `<div class="modal-task-note">${esc(t.note)}</div>` : ''}
        </div>
      </label>
      ${t.assigned_to ? `<span class="modal-task-assignee">${esc(t.assigned_to)}</span>` : ''}
      <button class="modal-task-delete" onclick="deleteModalTask(${t.id})" title="Remove">×</button>
    </div>
  `).join('');
  // Refresh the stat strip live as tasks are checked/added/removed
  renderSheetStats();
}

async function addModalTask() {
  const input = document.getElementById('modal-new-task');
  const assigneeEl = document.getElementById('modal-new-task-assignee');
  const noteEl = document.getElementById('modal-new-task-note');
  const title = input?.value?.trim();
  if (!title || !state.modalProjectId) return;
  try {
    await fetch(`/api/projects/${state.modalProjectId}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        assigned_to: assigneeEl?.value || null,
        note: noteEl?.value?.trim() || '',
      }),
    });
    input.value = '';
    if (assigneeEl) assigneeEl.value = '';
    if (noteEl) noteEl.value = '';
    await loadModalTasks(state.modalProjectId);
  } catch(e) { showToast('Failed to add task', true); }
}

async function toggleModalTask(id, done) {
  try {
    await fetch(`/api/tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ done }),
    });
    if (state.modalProjectId) await loadModalTasks(state.modalProjectId);
  } catch(e) { showToast('Failed to update task', true); }
}

async function deleteModalTask(id) {
  try {
    await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
    if (state.modalProjectId) await loadModalTasks(state.modalProjectId);
  } catch(e) { showToast('Failed to delete task', true); }
}

/* ─── MODAL NOTE HISTORY ─────────────────────────────────────────────────────── */
async function loadModalNotes(projectId) {
  try {
    const res = await fetch(`/api/updates?project_id=${projectId}&limit=30`);
    const notes = await res.json();
    renderModalNotes(notes);
  } catch(e) { console.error('loadModalNotes:', e); }
}

function renderModalNotes(notes) {
  const container = document.getElementById('modal-notes-history');
  if (!container) return;
  if (notes.length === 0) {
    container.innerHTML = `<div style="color:var(--text3);font-size:12px;padding:8px 0">No notes logged yet.</div>`;
    return;
  }
  container.innerHTML = notes.map(n => `
    <div class="modal-note-entry">
      <div class="modal-note-text">${esc(n.note || '—')}</div>
      <div class="modal-note-meta">
        ${n.owner ? `${esc(n.owner)} · ` : ''}
        ${n.status ? `<span class="badge ${n.status}" style="font-size:8px;padding:1px 5px;vertical-align:middle">${n.status}</span> · ` : ''}
        ${formatDateTime(n.created_at)}
      </div>
    </div>
  `).join('');
}

async function addModalNote() {
  const textarea = document.getElementById('modal-quick-note');
  const note = textarea?.value?.trim();
  if (!note || !state.modalProjectId) { showToast('Write a note first', true); return; }
  try {
    await fetch('/api/updates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_id: state.modalProjectId, note, source: 'manual' }),
    });
    textarea.value = '';
    showToast('✓ Progress logged');
    // Refresh updates so kanban cards, activity log, etc. all show the new entry immediately
    await loadUpdates();
    renderAll();
    await loadModalNotes(state.modalProjectId);
  } catch(e) { showToast('Failed to log progress', true); }
}

/* ─── BRAINSTORM VOICE + AI PARSE ───────────────────────────────────────────── */
let brainstormMicRec = null;
let brainstormMicActive = false;
let brainstormParsedIdeas = [];

async function toggleBrainstormMic() {
  const btn  = document.getElementById('brainstorm-mic-btn');
  const area = document.getElementById('brainstorm-ai-text');

  if (brainstormMicActive) {
    brainstormMicRec?.stop();
    return;
  }

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    showToast('Mic access denied', true);
    return;
  }

  const chunks = [];
  brainstormMicRec = new MediaRecorder(stream);
  brainstormMicActive = true;
  if (btn) { btn.classList.add('mic-active'); btn.textContent = '🔴'; }
  if (area) area.placeholder = 'Recording — tap 🔴 when done…';

  brainstormMicRec.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };

  brainstormMicRec.onstop = async () => {
    brainstormMicActive = false;
    stream.getTracks().forEach(t => t.stop());
    if (btn) { btn.classList.remove('mic-active'); btn.textContent = '⏳'; btn.disabled = true; }

    try {
      const blob = new Blob(chunks, { type: brainstormMicRec.mimeType });
      const ext  = brainstormMicRec.mimeType.includes('mp4') ? 'mp4' : 'webm';
      const form = new FormData();
      form.append('audio', blob, `brainstorm.${ext}`);
      const res  = await fetch('/api/transcribe', { method: 'POST', body: form });
      const data = await res.json();
      if (data.text) {
        const existing = area.value.trim();
        area.value = existing ? existing + ' ' + data.text : data.text;
      } else {
        showToast('No speech detected', true);
      }
    } catch {
      showToast('Transcription failed', true);
    } finally {
      if (btn) { btn.textContent = '🎤'; btn.disabled = false; }
      if (area) area.placeholder = 'Just talk — ramble through everything on your mind about this project. Claude will sort it into clean ideas…';
    }
  };

  brainstormMicRec.start();
}

async function parseBrainstorm() {
  const text = document.getElementById('brainstorm-ai-text')?.value?.trim();
  const projectId = state.modalProjectId;
  if (!text) { showToast('Dictate or type some ideas first', true); return; }
  if (!projectId) return;

  const btn = document.getElementById('brainstorm-parse-btn');
  btn.disabled = true;
  btn.textContent = 'Parsing…';

  try {
    const res = await fetch(`/api/projects/${projectId}/brainstorm-parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    const data = await res.json();
    if (!res.ok) { showToast(data.error || 'Parse failed', true); btn.disabled = false; btn.textContent = 'Parse with Claude →'; return; }

    brainstormParsedIdeas = data.ideas || [];
    renderBrainstormPreview(brainstormParsedIdeas);
    document.getElementById('brainstorm-ai-section').style.display = 'none';
    document.getElementById('brainstorm-preview').style.display = '';
  } catch(e) {
    showToast('Failed to parse', true);
    btn.disabled = false;
    btn.textContent = 'Parse with Claude →';
  }
}

function renderBrainstormPreview(ideas) {
  const container = document.getElementById('brainstorm-preview-list');
  if (!ideas.length) {
    container.innerHTML = `<div style="color:var(--text3);font-style:italic;padding:12px 0">No ideas found — try again with more detail.</div>`;
    return;
  }
  container.innerHTML = ideas.map((idea, i) => `
    <div class="brainstorm-preview-item" id="bpi-${i}">
      <div class="idea-bullet">💡</div>
      <div class="brainstorm-preview-text" contenteditable="true" id="bpi-text-${i}">${esc(idea)}</div>
      <button class="idea-delete" onclick="removeBrainstormPreviewItem(${i})">×</button>
    </div>
  `).join('');
}

function removeBrainstormPreviewItem(i) {
  brainstormParsedIdeas[i] = null;
  const el = document.getElementById(`bpi-${i}`);
  if (el) el.style.display = 'none';
}

function closeBrainstormPreview() {
  document.getElementById('brainstorm-preview').style.display = 'none';
  document.getElementById('brainstorm-ai-section').style.display = '';
  const btn = document.getElementById('brainstorm-parse-btn');
  if (btn) { btn.disabled = false; btn.textContent = 'Parse with Claude →'; }
}

async function logAllBrainstormIdeas() {
  const projectId = state.modalProjectId;
  if (!projectId) return;

  const ideas = brainstormParsedIdeas
    .map((idea, i) => {
      if (!idea) return null;
      const el = document.getElementById(`bpi-text-${i}`);
      return el ? el.innerText.trim() : idea;
    })
    .filter(Boolean);

  if (!ideas.length) { showToast('Nothing to log', true); return; }

  try {
    await Promise.all(ideas.map(text =>
      fetch(`/api/projects/${projectId}/ideas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
    ));
    showToast(`💡 ${ideas.length} idea${ideas.length !== 1 ? 's' : ''} logged`);
    // Reset
    document.getElementById('brainstorm-preview').style.display = 'none';
    document.getElementById('brainstorm-ai-section').style.display = '';
    document.getElementById('brainstorm-ai-text').value = '';
    const btn = document.getElementById('brainstorm-parse-btn');
    if (btn) { btn.disabled = false; btn.textContent = 'Parse with Claude →'; }
    brainstormParsedIdeas = [];
    await loadModalIdeas(projectId);
  } catch(e) { showToast('Failed to log ideas', true); }
}

/* ─── BRAINSTORM IDEAS ───────────────────────────────────────────────────────── */

async function loadModalIdeas(projectId) {
  try {
    const res = await fetch(`/api/projects/${projectId}/ideas`);
    const ideas = await res.json();
    // Discard if user switched projects before response came back
    if (state.modalProjectId !== projectId) return;
    renderModalIdeas(projectId, ideas);
  } catch(e) { console.error('loadModalIdeas:', e); }
}

function renderModalIdeas(projectId, ideas) {
  const container = document.getElementById('modal-ideas-list');
  if (!container) return;
  if (!ideas.length) {
    container.innerHTML = `<div style="color:var(--text3);font-size:12px;padding:10px 0;font-style:italic">No ideas yet — drop something here, no filter needed.</div>`;
    return;
  }
  container.innerHTML = ideas.map(idea => `
    <div class="idea-entry">
      <div class="idea-bullet">💡</div>
      <div class="idea-text">${esc(idea.text)}</div>
      <div class="idea-meta">${formatDateTime(idea.created_at)}</div>
      <button class="idea-delete" onclick="deleteModalIdea(${projectId}, ${idea.id})" title="Remove idea">×</button>
    </div>
  `).join('');
}

async function addModalIdea() {
  const input = document.getElementById('modal-idea-input');
  const text = input?.value?.trim();
  if (!text || !state.modalProjectId) { showToast('Type an idea first', true); return; }
  try {
    await fetch(`/api/projects/${state.modalProjectId}/ideas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    input.value = '';
    input.focus();
    showToast('💡 Idea captured');
    await loadModalIdeas(state.modalProjectId);
  } catch(e) { showToast('Failed to save idea', true); }
}

async function deleteModalIdea(projectId, ideaId) {
  await fetch(`/api/projects/${projectId}/ideas/${ideaId}`, { method: 'DELETE' });
  await loadModalIdeas(projectId);
}

/* ─── BRAINSTORM POPUP (from kanban card) ───────────────────────────────────── */

async function showIdeasPopup(projectId, projectName) {
  state.ideasPopupProjectId = projectId;
  document.getElementById('ideas-popup-title').textContent = projectName;
  document.getElementById('ideas-popup-input').value = '';
  document.getElementById('ideas-popup-overlay').classList.add('open');
  const res = await fetch(`/api/projects/${projectId}/ideas`);
  const ideas = await res.json();
  renderIdeasPopup(projectId, ideas);
}

function renderIdeasPopup(projectId, ideas) {
  const container = document.getElementById('ideas-popup-body');
  if (!ideas.length) {
    container.innerHTML = `<div style="color:var(--text3);font-size:12px;padding:16px 0;font-style:italic">No ideas yet — first one wins.</div>`;
    return;
  }
  container.innerHTML = ideas.map(idea => `
    <div class="idea-entry">
      <div class="idea-bullet">💡</div>
      <div class="idea-text">${esc(idea.text)}</div>
      <div class="idea-meta">${formatDateTime(idea.created_at)}</div>
      <button class="idea-delete" onclick="deleteIdeasPopupEntry(${projectId}, ${idea.id})" title="Remove">×</button>
    </div>
  `).join('');
}

async function addIdeasPopupEntry() {
  const input = document.getElementById('ideas-popup-input');
  const text = input?.value?.trim();
  const projectId = state.ideasPopupProjectId;
  if (!text || !projectId) return;
  await fetch(`/api/projects/${projectId}/ideas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  input.value = '';
  input.focus();
  showToast('💡 Idea captured');
  const res = await fetch(`/api/projects/${projectId}/ideas`);
  renderIdeasPopup(projectId, await res.json());
}

async function deleteIdeasPopupEntry(projectId, ideaId) {
  await fetch(`/api/projects/${projectId}/ideas/${ideaId}`, { method: 'DELETE' });
  const res = await fetch(`/api/projects/${projectId}/ideas`);
  renderIdeasPopup(projectId, await res.json());
}

function closeIdeasPopup() {
  document.getElementById('ideas-popup-overlay').classList.remove('open');
}

function closeProjectModal(e) {
  if (e && e.target !== document.getElementById('project-modal')) return;
  document.getElementById('project-modal').classList.remove('open');
}

async function saveProject() {
  // Only handles NEW project creation — existing projects auto-save via autoSaveField()
  const payload = {
    name: document.getElementById('modal-name').value.trim(),
    status: document.getElementById('modal-status').value,
    owner: document.getElementById('modal-owner').value,
    goal_date: document.getElementById('modal-goal-date').value || null,
    packaging_date: document.getElementById('modal-packaging-date').value || null,
    notes: document.getElementById('modal-notes').value.trim(),
  };
  if (!payload.name) { showToast('Project name is required', true); return; }
  try {
    const res = await fetch('/api/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    if (!res.ok) throw new Error('Save failed');
    document.getElementById('project-modal').classList.remove('open');
    showToast('✓ Project created');
    await loadAll();
  } catch (e) { showToast('Failed to create project', true); }
}

async function deleteProject() {
  const id = document.getElementById('modal-project-id').value;
  if (!id) return;
  if (!confirm('Delete this project? This cannot be undone.')) return;
  await fetch(`/api/projects/${id}`, { method: 'DELETE' });
  document.getElementById('project-modal').classList.remove('open');
  showToast('Project deleted');
  await loadAll();
}

async function confirmDelete(id) {
  if (!confirm('Delete this project?')) return;
  await fetch(`/api/projects/${id}`, { method: 'DELETE' });
  showToast('Project deleted');
  await loadAll();
}

/* ─── INLINE DATE EDITING ───────────────────────────────────────────────────── */
function clickableDate(projectId, field, value, cls, days) {
  const label = value ? formatDate(value) : '<span class="add-date-hint">+ set date</span>';
  const daysLabel = days !== null
    ? `<span class="date-days-hint ${cls}">${days < 0 ? Math.abs(days)+'d over' : days+'d'}</span>`
    : '';
  return `<span class="clickable-date ${cls}" onclick="activateDateEdit(this,${projectId},'${field}','${value||''}')">
    ${label}${daysLabel}
  </span>`;
}

function activateDateEdit(el, projectId, field, currentValue) {
  const input = document.createElement('input');
  input.type  = 'date';
  input.value = currentValue;
  input.className = 'inline-date-active';
  el.replaceWith(input);
  input.focus();
  input.onchange = () => quickSaveDate(projectId, field, input.value);
  input.onblur   = () => { if (!input._saving) renderAll(); };
}

async function quickSaveDate(id, field, value) {
  const p = state.projects.find(x => x.id === id);
  if (!p) return;
  p[field] = value || null; // optimistic
  updatePkgCountdown();
  try {
    await fetch(`/api/projects/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: value || null }),
    });
    showToast('✓ Date updated');
    renderAll();
  } catch(e) { showToast('Failed to save date', true); }
}

/* ─── DATE REVIEW VIEW ───────────────────────────────────────────────────────── */
function renderDateReview() {
  const container = document.getElementById('date-review-table');
  if (!container) return;
  const active = state.projects.filter(p => p.status !== 'done').sort((a,b) => {
    // Sort by most urgent: projects with nearest deadline first
    const aDate = a.goal_date || a.packaging_date || '9999';
    const bDate = b.goal_date || b.packaging_date || '9999';
    return aDate.localeCompare(bDate);
  });

  if (!active.length) {
    container.innerHTML = `<div style="color:var(--text3);padding:32px 0;text-align:center">No active projects.</div>`;
    return;
  }

  const today = new Date();
  container.innerHTML = `
    <table class="date-review-tbl">
      <thead>
        <tr>
          <th>Project</th>
          <th>Status</th>
          <th>Goal Date</th>
          <th>Packaging Due</th>
          <th>Gap</th>
        </tr>
      </thead>
      <tbody>
        ${active.map(p => {
          const goalDays = p.goal_date ? Math.ceil((new Date(p.goal_date + 'T00:00:00') - today) / 86400000) : null;
          const pkgDays  = p.packaging_date ? Math.ceil((new Date(p.packaging_date + 'T00:00:00') - today) / 86400000) : null;
          const goalCls  = goalDays === null ? '' : goalDays < 0 ? 'dr-overdue' : goalDays < 14 ? 'dr-soon' : '';
          const pkgCls   = pkgDays  === null ? '' : pkgDays  < 0 ? 'dr-overdue' : pkgDays  < 7  ? 'dr-soon' : '';
          // Gap between packaging and goal
          const gap = (p.goal_date && p.packaging_date)
            ? Math.ceil((new Date(p.goal_date + 'T00:00:00') - new Date(p.packaging_date + 'T00:00:00')) / 86400000)
            : null;
          const gapCls = gap !== null && gap < 7 ? 'dr-gap-tight' : '';
          return `
          <tr class="dr-row">
            <td class="dr-name">
              <div>${esc(p.name)}</div>
              <div class="dr-owner">${p.owner || 'Unassigned'}</div>
            </td>
            <td><span class="badge ${p.status}">${p.status}</span></td>
            <td class="${goalCls}">
              <input type="date" class="dr-date-input" value="${p.goal_date || ''}"
                     onchange="quickSaveDate(${p.id}, 'goal_date', this.value)">
              ${goalDays !== null ? `<div class="dr-days ${goalCls}">${goalDays < 0 ? `${Math.abs(goalDays)}d overdue` : `${goalDays}d`}</div>` : '<div class="dr-days" style="color:var(--text3)">not set</div>'}
            </td>
            <td class="${pkgCls}">
              <input type="date" class="dr-date-input" value="${p.packaging_date || ''}"
                     onchange="quickSaveDate(${p.id}, 'packaging_date', this.value)">
              ${pkgDays !== null ? `<div class="dr-days ${pkgCls}">${pkgDays < 0 ? `${Math.abs(pkgDays)}d overdue` : `${pkgDays}d`}</div>` : '<div class="dr-days" style="color:var(--text3)">not set</div>'}
            </td>
            <td class="${gapCls}" style="text-align:center">
              ${gap !== null ? `<span class="dr-gap ${gapCls}">${gap}d buffer</span>` : '<span style="color:var(--text3);font-size:11px">—</span>'}
            </td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>`;
}

/* ─── INLINE STATUS CHANGE (Feature 1) ──────────────────────────────────────── */
const CRITICAL_CAP = 5;

async function changeProjectStatus(id, newStatus, selectEl) {
  // Hard cap: no more than CRITICAL_CAP projects can be "critical" at once
  if (newStatus === 'critical') {
    const currentCritical = state.projects.filter(p => p.status === 'critical' && p.id !== id);
    if (currentCritical.length >= CRITICAL_CAP) {
      const names = currentCritical.slice(0, CRITICAL_CAP).map(p => `• ${p.name}`).join('\n');
      alert(`Critical is capped at ${CRITICAL_CAP} projects.\n\nCurrently critical:\n${names}\n\nDemote one first — if everything is critical, nothing is.`);
      if (selectEl) selectEl.value = state.projects.find(p => p.id === id)?.status || 'upcoming';
      return;
    }
  }

  if (selectEl) selectEl.className = `inline-status-select ${newStatus}`;
  try {
    await fetch(`/api/projects/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus }),
    });
    showToast(`✓ Status → ${newStatus}`);
    await loadAll();
  } catch(e) {
    showToast('Failed to update status', true);
  }
}

/* ─── INLINE PACKAGING DATE (Feature 4) ─────────────────────────────────────── */
async function setPackagingDateInline(id, dateVal) {
  if (!dateVal) return;
  try {
    await fetch(`/api/projects/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ packaging_date: dateVal }),
    });
    showToast('✓ Packaging date set');
    await loadAll();
  } catch(e) {
    showToast('Failed to set packaging date', true);
  }
}

/* ─── PACKAGING CHECKLIST (Feature 5) ───────────────────────────────────────── */
async function togglePkgStep(projectId, step, checked) {
  // Optimistically update local state
  const p = state.projects.find(x => x.id === projectId);
  if (p) {
    let cl = {};
    try { cl = JSON.parse(p.packaging_checklist || '{}'); } catch(e) {}
    cl[step] = checked;
    p.packaging_checklist = JSON.stringify(cl);
    renderPackaging(); // instant re-render, no flicker
  }
  try {
    await fetch(`/api/projects/${projectId}/pkg-checklist`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ step, checked }),
    });
  } catch(e) {
    showToast('Failed to update checklist', true);
    await loadAll(); // revert on error
  }
}

/* ─── NOTES POPUP ────────────────────────────────────────────────────────────── */
async function showNotesPopup(projectId, projectName) {
  const overlay = document.getElementById('notes-popup-overlay');
  const title   = document.getElementById('notes-popup-title');
  const body    = document.getElementById('notes-popup-body');
  if (!overlay) return;

  title.textContent = projectName;
  body.innerHTML = `<div style="color:var(--text3);font-size:12px;padding:20px 0;text-align:center">Loading…</div>`;
  overlay.classList.add('open');

  try {
    const res = await fetch(`/api/updates?project_id=${projectId}&limit=50`);
    const notes = await res.json();

    if (notes.length === 0) {
      body.innerHTML = `<div class="log-empty" style="margin:0"><div class="log-empty-icon">📋</div>No progress logged yet. Log the first update.</div>`;
      return;
    }

    body.innerHTML = notes.map(n => renderLogEntry(n)).join('');
  } catch(e) {
    body.innerHTML = `<div style="color:var(--red);padding:16px">Failed to load notes.</div>`;
  }
}

function closeNotesPopup() {
  document.getElementById('notes-popup-overlay')?.classList.remove('open');
}

/* ─── VIEW NAVIGATION ────────────────────────────────────────────────────────── */
function showView(name, el) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const view = document.getElementById(`view-${name}`);
  if (view) view.classList.add('active');
  if (el) el.classList.add('active');
  else {
    const navEl = document.querySelector(`[data-view="${name}"]`);
    if (navEl) navEl.classList.add('active');
  }
  state.activeView = name;
}

function toggleMoreNav(btn) {
  const section = document.getElementById('nav-more-section');
  const arrow   = btn.querySelector('.nav-more-arrow');
  const open    = section.style.display === 'none';
  section.style.display = open ? '' : 'none';
  if (arrow) arrow.style.transform = open ? 'rotate(90deg)' : '';
}

/* ─── TOAST ──────────────────────────────────────────────────────────────────── */
let toastTimer;
function showToast(msg, isError = false) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.className = 'toast' + (isError ? ' error' : '');
  t.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.style.display = 'none'; }, 2800);
}

/* ─── HELPERS ────────────────────────────────────────────────────────────────── */
function esc(s) {
  return (s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function formatDate(d) {
  if (!d) return '—';
  return new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const today = new Date(); today.setHours(0,0,0,0);
  return Math.round((new Date(dateStr + 'T00:00:00') - today) / 86400000);
}

function daysAgo(dateStr) {
  if (!dateStr) return null;
  // SQLite returns UTC datetime like "2025-01-15 14:30:00" — normalize to ISO
  const normalized = dateStr.replace(' ', 'T').replace(/Z?$/, 'Z');
  return Math.max(0, Math.floor((Date.now() - new Date(normalized)) / 86400000));
}

function taskPercent(tasks) {
  if (!tasks || tasks === '0/0') return 0;
  const [done, total] = tasks.split('/').map(Number);
  if (!total || total === 0) return 0;
  return Math.round((done / total) * 100);
}

function ownerTag(owner) {
  const o = owner || 'Unassigned';
  const color = OWNER_COLORS[o] || '#555';
  return `<div class="owner-tag"><div class="owner-dot" style="background:${color}"></div>${esc(o)}</div>`;
}

function ownerTagSmall(owner) {
  const o = owner || 'Unassigned';
  const color = OWNER_COLORS[o] || '#555';
  return `<span style="color:${color};font-size:10px">${esc(o)}</span>`;
}

function statusEmoji(status) {
  const map = { critical: '🔴', urgent: '🟠', blocked: '🔒', upcoming: '🟡', done: '✅', 'on-deck': '📥' };
  return map[status] || '📌';
}

/* ─── KEYBOARD SHORTCUTS ─────────────────────────────────────────────────────── */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.getElementById('project-modal')?.classList.remove('open');
    closeNotesPopup();
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'n') {
    e.preventDefault();
    openNewProjectModal();
  }
});

/* ─── START ──────────────────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', init);
