const db = require('../db');

const STATUS_KEYWORDS = {
  done: ['completed', 'done', 'finished', 'shipped', 'complete', 'wrapped up', 'ready to ship', 'sent it'],
  blocked: ['waiting on', 'blocked', 'need .step', 'needs step', 'waiting for files', 'stuck', 'on hold'],
  critical: ['overdue', 'late', 'missed deadline', 'urgent', 'asap', 'immediately'],
  ready: ['ready to share', 'ready for review', 'ready to go', 'looks good'],
  upcoming: ['in progress', 'working on', 'started', 'underway'],
};

function normalize(str) {
  return (str || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function fuzzyScore(a, b) {
  const na = normalize(a);
  const nb = normalize(b);
  if (na === nb) return 1.0;
  if (na.includes(nb) || nb.includes(na)) return 0.85;

  const wordsA = new Set(na.split(' ').filter(w => w.length > 2));
  const wordsB = nb.split(' ').filter(w => w.length > 2);
  if (wordsA.size === 0 || wordsB.length === 0) return 0;

  let matches = 0;
  for (const w of wordsB) {
    if (wordsA.has(w)) matches++;
    else {
      for (const wa of wordsA) {
        if (wa.includes(w) || w.includes(wa)) { matches += 0.5; break; }
      }
    }
  }
  return matches / Math.max(wordsA.size, wordsB.length);
}

function extractNote(subject, body) {
  const lines = (subject + '\n' + body).split('\n').map(l => l.trim()).filter(l => l.length > 10);
  const noteWorthy = lines.find(l =>
    /update|ready|done|complete|ship|block|wait|need|finish|send|photo|file|step|artwork|packaging/i.test(l)
  );
  return (noteWorthy || lines[0] || subject).substring(0, 200);
}

function detectStatus(text) {
  const nt = normalize(text);
  for (const [status, keywords] of Object.entries(STATUS_KEYWORDS)) {
    if (keywords.some(k => nt.includes(k))) return status;
  }
  return null;
}

function parseEmailForProject(subject, body) {
  const projects = db.prepare("SELECT id, name FROM projects WHERE status != 'done'").all();
  const fullText = subject + ' ' + body;

  let bestProject = null;
  let bestScore = 0;

  for (const project of projects) {
    const score = Math.max(
      fuzzyScore(project.name, subject),
      fuzzyScore(project.name, fullText) * 0.8
    );
    if (score > bestScore) {
      bestScore = score;
      bestProject = project;
    }
  }

  const HIGH_CONFIDENCE_THRESHOLD = 0.75;
  const LOW_CONFIDENCE_THRESHOLD = 0.35;

  const note = extractNote(subject, body);
  const detectedStatus = detectStatus(fullText);

  if (bestScore >= HIGH_CONFIDENCE_THRESHOLD) {
    return {
      project_id: bestProject.id,
      project_name: bestProject.name,
      note,
      status: detectedStatus,
      confidence: 'high',
    };
  }

  if (bestScore >= LOW_CONFIDENCE_THRESHOLD) {
    return {
      project_id: bestProject.id,
      project_name: bestProject.name,
      note,
      status: detectedStatus,
      confidence: 'low',
    };
  }

  return { project_id: null, project_name: null, note, status: null, confidence: 'none' };
}

module.exports = { parseEmailForProject };
