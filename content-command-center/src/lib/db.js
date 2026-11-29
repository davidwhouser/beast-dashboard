import { supabase } from './supabase.js'

// ── Generic helpers ───────────────────────────────────────

async function list(table, query = {}) {
  if (!supabase) return { data: [], error: null }
  let q = supabase.from(table).select('*')
  if (query.order)  q = q.order(query.order, { ascending: query.asc ?? true })
  if (query.eq)     Object.entries(query.eq).forEach(([col, val]) => { q = q.eq(col, val) })
  if (query.limit)  q = q.limit(query.limit)
  return q
}

async function get(table, id) {
  if (!supabase) return { data: null, error: null }
  return supabase.from(table).select('*').eq('id', id).single()
}

async function insert(table, row) {
  if (!supabase) return { data: { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() }, error: null }
  return supabase.from(table).insert(row).select().single()
}

async function update(table, id, fields) {
  if (!supabase) return { data: { id, ...fields }, error: null }
  return supabase.from(table).update(fields).eq('id', id).select().single()
}

async function remove(table, id) {
  if (!supabase) return { error: null }
  return supabase.from(table).delete().eq('id', id)
}

// ── ideas ─────────────────────────────────────────────────

export const ideas = {
  list:   ()           => list('ideas', { order: 'created_at', asc: false }),
  get:    (id)         => get('ideas', id),
  insert: (row)        => insert('ideas', row),
  update: (id, fields) => update('ideas', id, fields),
  delete: (id)         => remove('ideas', id),
}

// ── script_versions ───────────────────────────────────────

export const scriptVersions = {
  listForIdea: (idea_id) => list('script_versions', { eq: { idea_id }, order: 'version', asc: false }),
  insert:      (row)     => insert('script_versions', row),
  update:      (id, f)   => update('script_versions', id, f),
  delete:      (id)      => remove('script_versions', id),
}

// ── assets ────────────────────────────────────────────────

export const assets = {
  listForIdea: (idea_id) => list('assets', { eq: { idea_id }, order: 'created_at', asc: false }),
  insert:      (row)     => insert('assets', row),
  update:      (id, f)   => update('assets', id, f),
  delete:      (id)      => remove('assets', id),
}

// ── edits ─────────────────────────────────────────────────

export const edits = {
  listForIdea: (idea_id) => list('edits', { eq: { idea_id }, order: 'round', asc: true }),
  get:         (id)      => get('edits', id),
  insert:      (row)     => insert('edits', row),
  update:      (id, f)   => update('edits', id, f),
  delete:      (id)      => remove('edits', id),
}

// ── review_notes ──────────────────────────────────────────

export const reviewNotes = {
  listForEdit: (edit_id) => list('review_notes', { eq: { edit_id }, order: 'timecode_s', asc: true }),
  insert:      (row)     => insert('review_notes', row),
  update:      (id, f)   => update('review_notes', id, f),
  delete:      (id)      => remove('review_notes', id),
}

// ── published_posts ───────────────────────────────────────

export const publishedPosts = {
  list:        ()        => list('published_posts', { order: 'posted_at', asc: false }),
  listForEdit: (edit_id) => list('published_posts', { eq: { edit_id }, order: 'posted_at', asc: false }),
  insert:      (row)     => insert('published_posts', row),
  update:      (id, f)   => update('published_posts', id, f),
  delete:      (id)      => remove('published_posts', id),
}

// ── metric_snapshots ──────────────────────────────────────

export const metricSnapshots = {
  listForPost: (post_id) => list('metric_snapshots', { eq: { post_id }, order: 'captured_at', asc: false }),
  insert:      (row)     => insert('metric_snapshots', row),
  update:      (id, f)   => update('metric_snapshots', id, f),
}

// ── knowledge_entries ─────────────────────────────────────

export const knowledge = {
  list:   ()           => list('knowledge_entries', { order: 'category', asc: true }),
  insert: (row)        => insert('knowledge_entries', row),
  update: (id, fields) => update('knowledge_entries', id, fields),
  delete: (id)         => remove('knowledge_entries', id),
}

// ── research_items ────────────────────────────────────────

export const research = {
  list:   ()    => list('research_items', { order: 'captured_at', asc: false }),
  insert: (row) => insert('research_items', row),
  delete: (id)  => remove('research_items', id),
}

// ── ai_runs (append-only audit log) ──────────────────────

export const aiRuns = {
  list:   (limit = 50) => list('ai_runs', { order: 'created_at', asc: false, limit }),
  log:    (row)        => insert('ai_runs', row),
}

// ── posts pipeline (existing) ─────────────────────────────

export const posts = {
  list:         ()           => list('posts', { order: 'position', asc: true }),
  update:       (id, fields) => update('posts', id, fields),
  insert:       (row)        => insert('posts', row),
  delete:       (id)         => remove('posts', id),
}
