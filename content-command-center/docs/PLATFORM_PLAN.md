PROJECT: Upgrade this content command center into the
front end of an AI content production platform.
NON-NEGOTIABLE: preserve ALL existing data, ideas,
scripts, design and functionality. Every change is
additive. Do not remove or redesign any existing view.

CONTEXT
- Shorts (2-3 min max) for Instagram, YouTube, TikTok.
- Stage 1 (now): Claude in claude.ai edits videos via
  the Descript connector and reads/writes this app's
  data via the Supabase connector. This app is where I
  give direction, review cuts, leave notes, approve.
- Stage 2 (later): n8n on Railway + Claude API automate
  intake, edits, analytics, competitor research and a
  weekly learning review on the SAME tables. Design
  everything now so Stage 2 needs no rebuild.

STEP 1 - BACKUP + AUDIT (read-only, then STOP)
1. Export all existing data to a dated JSON file in
   /backups and commit + tag code as v1-pre-supabase.
2. Report: stack, deploy target, where data is stored,
   full schema with record counts, every view/feature.
3. Save this whole brief as docs/PLATFORM_PLAN.md.
4. STOP. Wait for my approval.

STEP 2 - SUPABASE DATA LAYER (after approval)
Tables (uuid ids, created_at/updated_at on all):
- ideas (+ legacy_id, legacy_json, status, pillar,
  product, platforms)
- script_versions (idea_id, version, text, hook, cta,
  caption, title, author human|ai, approved)
- assets (idea_id, drive_folder_url, drive_file_id,
  duration_s, take_notes)
- edits (idea_id, round, direction, edit_plan jsonb,
  editor default 'descript', editor_project_url,
  video_url, transcript, status, model, cost_usd)
- review_notes (edit_id, timecode_s, transcript_ref,
  tag hook|pacing|captions|broll|audio|other,
  note, round, resolved)
- posts (edit_id, platform, url, posted_at, caption)
- metric_snapshots (post_id, captured_at, window
  1h|24h|72h|7d|30d, views, reach, avg_watch_s,
  completion_pct, likes, comments, shares, saves,
  follows, retention_json, source api|manual)
- knowledge_entries (statement, category, status
  proposed|approved|rejected|retired, confidence,
  evidence jsonb, version, hard_limit boolean)
- research_items (platform, account, url, metrics
  jsonb, analysis, captured_at)  -- for Stage 2
- ai_runs (task, provider, model, prompt_version,
  input jsonb, output jsonb, cost_usd)
Rules: append new versions, never overwrite history.
Store provider/model names as data, not structure.
- Create ONE data-access module; route every existing
  read/write through it. Migrate all data with
  legacy_id + legacy_json. Verify counts match and
  show me. Keep old store read-only as fallback.
- Keys server-side only. Add simple login.

STEP 3 - PRODUCTION FEATURES (match existing design)
A) Production panel on each idea: status pipeline
   (idea > scripted > filmed > editing > in review >
   approved > posted), direction box, footage folder
   link, script version picker, Descript link.
B) Review screen: video player (plays edits.video_url),
   transcript beside it; tap a line or the timeline to
   add a tagged note; round history; buttons Approve /
   Request changes / Open in Descript.
C) Posts + metrics: add URLs per platform, metrics
   table by window, manual entry or paste.
D) Playbook view: knowledge_entries grouped by
   category; approve/reject/edit proposed rules;
   hard limits shown pinned.
E) Placeholder "Content Agent" chat panel (disabled,
   labeled Stage 2).

SEED knowledge_entries (approved, hard_limit where noted):
- HARD: No ballistic gel references.
- HARD: Never disclose Beast margins or cost structure.
- HARD: Co-owner framing: "we" / "Josh and I", never
  solo founder.
- Hardness framing: "over 30% higher on the Rockwell
  scale".
- Competitor line approved: "cheaper, faster, higher
  profit margin" (refers to their choices).
- Peak posting: Sunday 7pm, Monday 7am.
- Captions: ellipsis over period in casual captions;
  no extra emoji when the visual carries it.
- Keep technical accuracy while simplifying (e.g.
  nail vs hammer-face analogy).
- Captions/titles written alongside scripts.
- Export 1080p 60fps.

STEP 4 - BEFORE DEPLOY
Show me the plan, a diff summary and a test checklist
proving every existing feature still works. Deploy
only after I approve. Then give me: Supabase project
name, table list, and anything I must set up.
