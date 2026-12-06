-- Blomp S3-compatible private object metadata registry.
-- Object bytes remain in Blomp; Postgres stores ownership and listing metadata only.
create table if not exists public.blomp_objects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  object_key text not null unique,
  file_name text not null,
  content_type text not null default 'application/octet-stream',
  bytes bigint not null default 0 check (bytes >= 0),
  created_at timestamptz not null default now()
);

create index if not exists blomp_objects_user_created_idx
  on public.blomp_objects (user_id, created_at desc);

alter table public.blomp_objects enable row level security;
grant select, insert, delete on public.blomp_objects to authenticated;

drop policy if exists "Users can view own Blomp objects" on public.blomp_objects;
create policy "Users can view own Blomp objects"
  on public.blomp_objects for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own Blomp objects" on public.blomp_objects;
create policy "Users can insert own Blomp objects"
  on public.blomp_objects for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own Blomp objects" on public.blomp_objects;
create policy "Users can delete own Blomp objects"
  on public.blomp_objects for delete to authenticated
  using ((select auth.uid()) = user_id);
