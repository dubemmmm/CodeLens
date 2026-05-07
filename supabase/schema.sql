-- Run this once in your Supabase SQL editor (or via `supabase db push`).
-- The server uses the service_role key to insert rows; no RLS policies are
-- needed for Phase 2 — tighten later if you expose any client-side writes.

create extension if not exists "uuid-ossp";

create table if not exists sessions (
  id uuid primary key,
  created_at timestamptz not null default now(),
  repo_owner text not null,
  repo_name text not null,
  repo_ref text not null
);

alter table sessions add column if not exists repo_url text;
alter table sessions add column if not exists problem_brief text;
alter table sessions add column if not exists time_limit_minutes int;
alter table sessions add column if not exists token_budget int;
alter table sessions add column if not exists share_token text;
alter table sessions add column if not exists status text not null default 'ad_hoc';
alter table sessions add column if not exists started_at timestamptz;
alter table sessions add column if not exists submitted_at timestamptz;
alter table sessions add column if not exists workspace_status text not null default 'not_ready';
alter table sessions add column if not exists workspace_path text;
alter table sessions add column if not exists workspace_error text;

create unique index if not exists sessions_share_token_idx
  on sessions(share_token)
  where share_token is not null;

create table if not exists chat_messages (
  id bigserial primary key,
  session_id uuid not null references sessions(id) on delete cascade,
  created_at timestamptz not null default now(),
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  context_path text,
  model text,
  input_tokens int,
  output_tokens int,
  cache_read_input_tokens int,
  cache_creation_input_tokens int,
  stop_reason text
);

create index if not exists chat_messages_session_idx
  on chat_messages(session_id, created_at);

create table if not exists events (
  id bigserial primary key,
  session_id uuid not null references sessions(id) on delete cascade,
  created_at timestamptz not null default now(),
  occurred_at timestamptz not null,
  event_type text not null,
  path text,
  payload jsonb not null default '{}'::jsonb
);

create index if not exists events_session_created_idx
  on events(session_id, created_at);

create index if not exists events_session_occurred_idx
  on events(session_id, occurred_at);
