-- ============================================================
-- Migration 002 — Platform upgrade data layer
-- Run in Supabase SQL editor
-- ============================================================

-- ── Extend ideas table ────────────────────────────────────
alter table ideas
  add column if not exists legacy_id   uuid,
  add column if not exists legacy_json jsonb,
  add column if not exists pillar      text,
  add column if not exists product     text,
  add column if not exists platforms   text[] default '{}';

-- Backfill legacy_id from existing id
update ideas set legacy_id = id, legacy_json = to_jsonb(ideas.*) where legacy_id is null;

-- ── script_versions ───────────────────────────────────────
create table if not exists script_versions (
  id         uuid primary key default gen_random_uuid(),
  idea_id    uuid not null references ideas(id) on delete cascade,
  version    integer not null default 1,
  text       text,
  hook       text,
  cta        text,
  caption    text,
  title      text,
  author     text not null default 'human' check (author in ('human','ai')),
  approved   boolean not null default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ── assets ────────────────────────────────────────────────
create table if not exists assets (
  id               uuid primary key default gen_random_uuid(),
  idea_id          uuid not null references ideas(id) on delete cascade,
  drive_folder_url text,
  drive_file_id    text,
  duration_s       integer,
  take_notes       text,
  created_at       timestamptz default now(),
  updated_at       timestamptz default now()
);

-- ── edits ─────────────────────────────────────────────────
create table if not exists edits (
  id                 uuid primary key default gen_random_uuid(),
  idea_id            uuid not null references ideas(id) on delete cascade,
  round              integer not null default 1,
  direction          text,
  edit_plan          jsonb default '{}',
  editor             text not null default 'descript',
  editor_project_url text,
  video_url          text,
  transcript         text,
  status             text not null default 'pending'
                       check (status in ('pending','in-progress','review','approved','posted')),
  model              text,
  cost_usd           numeric(10,4),
  created_at         timestamptz default now(),
  updated_at         timestamptz default now()
);

-- ── review_notes ──────────────────────────────────────────
create table if not exists review_notes (
  id             uuid primary key default gen_random_uuid(),
  edit_id        uuid not null references edits(id) on delete cascade,
  timecode_s     numeric(10,2),
  transcript_ref text,
  tag            text check (tag in ('hook','pacing','captions','broll','audio','other')),
  note           text not null,
  round          integer not null default 1,
  resolved       boolean not null default false,
  created_at     timestamptz default now()
);

-- ── published_posts ───────────────────────────────────────
-- (named published_posts to avoid collision with existing posts pipeline table)
create table if not exists published_posts (
  id         uuid primary key default gen_random_uuid(),
  edit_id    uuid references edits(id) on delete set null,
  platform   text not null,
  url        text,
  posted_at  timestamptz,
  caption    text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ── metric_snapshots ──────────────────────────────────────
create table if not exists metric_snapshots (
  id              uuid primary key default gen_random_uuid(),
  post_id         uuid not null references published_posts(id) on delete cascade,
  captured_at     timestamptz default now(),
  time_window     text not null check (time_window in ('1h','24h','72h','7d','30d')),
  views           integer,
  reach           integer,
  avg_watch_s     numeric(10,2),
  completion_pct  numeric(5,2),
  likes           integer,
  comments        integer,
  shares          integer,
  saves           integer,
  follows         integer,
  retention_json  jsonb default '{}',
  source          text not null default 'manual' check (source in ('api','manual')),
  created_at      timestamptz default now(),
  unique(post_id, time_window, captured_at)
);

-- ── knowledge_entries ─────────────────────────────────────
create table if not exists knowledge_entries (
  id         uuid primary key default gen_random_uuid(),
  statement  text not null,
  category   text not null,
  status     text not null default 'approved'
               check (status in ('proposed','approved','rejected','retired')),
  confidence numeric(3,2) default 1.0,
  evidence   jsonb default '{}',
  version    integer not null default 1,
  hard_limit boolean not null default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ── research_items (Stage 2) ──────────────────────────────
create table if not exists research_items (
  id          uuid primary key default gen_random_uuid(),
  platform    text not null,
  account     text,
  url         text,
  metrics     jsonb default '{}',
  analysis    text,
  captured_at timestamptz default now(),
  created_at  timestamptz default now()
);

-- ── ai_runs ───────────────────────────────────────────────
create table if not exists ai_runs (
  id             uuid primary key default gen_random_uuid(),
  task           text not null,
  provider       text not null,
  model          text not null,
  prompt_version text,
  input          jsonb default '{}',
  output         jsonb default '{}',
  cost_usd       numeric(10,4),
  created_at     timestamptz default now()
);

-- ── RLS policies ──────────────────────────────────────────
alter table script_versions  enable row level security;
alter table assets           enable row level security;
alter table edits            enable row level security;
alter table review_notes     enable row level security;
alter table published_posts  enable row level security;
alter table metric_snapshots enable row level security;
alter table knowledge_entries enable row level security;
alter table research_items   enable row level security;
alter table ai_runs          enable row level security;

create policy "Public read/write script_versions"  on script_versions  for all using (true) with check (true);
create policy "Public read/write assets"           on assets           for all using (true) with check (true);
create policy "Public read/write edits"            on edits            for all using (true) with check (true);
create policy "Public read/write review_notes"     on review_notes     for all using (true) with check (true);
create policy "Public read/write published_posts"  on published_posts  for all using (true) with check (true);
create policy "Public read/write metric_snapshots" on metric_snapshots for all using (true) with check (true);
create policy "Public read/write knowledge_entries" on knowledge_entries for all using (true) with check (true);
create policy "Public read/write research_items"   on research_items   for all using (true) with check (true);
create policy "Public read/write ai_runs"          on ai_runs          for all using (true) with check (true);

-- ── updated_at triggers ───────────────────────────────────
create or replace trigger script_versions_updated_at
  before update on script_versions for each row execute function set_updated_at();
create or replace trigger assets_updated_at
  before update on assets for each row execute function set_updated_at();
create or replace trigger edits_updated_at
  before update on edits for each row execute function set_updated_at();
create or replace trigger published_posts_updated_at
  before update on published_posts for each row execute function set_updated_at();
create or replace trigger knowledge_entries_updated_at
  before update on knowledge_entries for each row execute function set_updated_at();

-- ── Seed knowledge_entries ────────────────────────────────
insert into knowledge_entries (statement, category, hard_limit, status) values
  ('No ballistic gel references.',                                                                     'brand',     true,  'approved'),
  ('Never disclose Beast margins or cost structure.',                                                  'brand',     true,  'approved'),
  ('Co-owner framing: use "we" or "Josh and I", never solo founder.',                                 'brand',     true,  'approved'),
  ('Hardness framing: "over 30% higher on the Rockwell scale".',                                      'product',   false, 'approved'),
  ('Competitor line approved: "cheaper, faster, higher profit margin" (refers to their choices).',    'brand',     false, 'approved'),
  ('Peak posting: Sunday 7pm, Monday 7am.',                                                           'posting',   false, 'approved'),
  ('Captions: ellipsis over period in casual captions; no extra emoji when the visual carries it.',   'copy',      false, 'approved'),
  ('Keep technical accuracy while simplifying (e.g. nail vs hammer-face analogy).',                   'copy',      false, 'approved'),
  ('Captions and titles are written alongside scripts, not after.',                                   'workflow',  false, 'approved'),
  ('Export 1080p 60fps.',                                                                             'technical', false, 'approved')
on conflict do nothing;

-- ── Reload schema cache ───────────────────────────────────
notify pgrst, 'reload schema';
