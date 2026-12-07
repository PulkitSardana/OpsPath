-- Idempotent Supabase migration template. Safe to run twice.
-- Name the file supabase/migrations/<timestamp>_<what_it_does>.sql

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

alter table public.projects enable row level security;

drop policy if exists "Owners can read their projects" on public.projects;
create policy "Owners can read their projects" on public.projects
  for select using ((select auth.uid()) = owner_id);

drop policy if exists "Owners can write their projects" on public.projects;
create policy "Owners can write their projects" on public.projects
  for all using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create index if not exists projects_owner_id_idx on public.projects (owner_id);

-- Adding a required column to a table with rows: add with a default first.
alter table public.projects add column if not exists status text not null default 'active';
