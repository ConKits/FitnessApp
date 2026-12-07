-- FitNotes cloud sync: run once in Supabase → SQL Editor → New query → Run.
-- One row per user holding that user's app data. Row level security makes sure
-- each signed-in user can only read and write their own row.

create table if not exists public.fitnotes_state (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.fitnotes_state enable row level security;

drop policy if exists "Read own data"   on public.fitnotes_state;
drop policy if exists "Insert own data" on public.fitnotes_state;
drop policy if exists "Update own data" on public.fitnotes_state;
drop policy if exists "Delete own data" on public.fitnotes_state;

create policy "Read own data"   on public.fitnotes_state for select to authenticated using ((select auth.uid()) = user_id);
create policy "Insert own data" on public.fitnotes_state for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own data" on public.fitnotes_state for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own data" on public.fitnotes_state for delete to authenticated using ((select auth.uid()) = user_id);

-- Signed-in users only; anonymous visitors get nothing.
revoke all on public.fitnotes_state from anon;
grant select, insert, update, delete on public.fitnotes_state to authenticated;
