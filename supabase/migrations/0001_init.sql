-- GovAI Ops POC — initial schema.
-- Run this once in Supabase: Dashboard > SQL Editor > paste & Run.

create table if not exists workspace (
  id          text primary key,
  name        text not null,
  created_at  timestamptz not null default now()
);

create table if not exists module_state (
  workspace_id text not null references workspace(id) on delete cascade,
  module       text not null,
  data         jsonb not null default '{}'::jsonb,
  updated_at   timestamptz not null default now(),
  primary key (workspace_id, module),
  constraint module_state_module_check check (
    module in ('inventory','risk','mitigation','metrics','incident','crisis','vendor')
  )
);

create table if not exists ai_analysis (
  id           bigserial primary key,
  workspace_id text not null references workspace(id) on delete cascade,
  module       text not null,
  prompt       text not null,
  response     text not null,
  model        text not null,
  created_at   timestamptz not null default now(),
  constraint ai_analysis_module_check check (
    module in ('inventory','risk','mitigation','metrics','incident','crisis','vendor')
  )
);

create index if not exists ai_analysis_lookup
  on ai_analysis (workspace_id, module, created_at desc);

-- Seed the default single-user POC workspace.
insert into workspace (id, name)
values ('default', 'Default Workspace')
on conflict (id) do nothing;

-- Supabase enables RLS by default on new tables, which blocks all reads/writes
-- from the anon/publishable key until policies exist. For this single-user POC
-- where the only client is our trusted Express server, disable RLS so the
-- publishable key works. When you move to multi-tenant, re-enable RLS, write
-- policies scoped to auth.uid(), and switch the server to the secret key.
alter table public.workspace    disable row level security;
alter table public.module_state disable row level security;
alter table public.ai_analysis  disable row level security;
