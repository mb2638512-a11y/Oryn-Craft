-- Advanced creator profile controls, cover media, blocks and reports.
alter table public.profiles
  add column if not exists cover_path text,
  add column if not exists profile_visibility text not null default 'public'
    check (profile_visibility in ('public','private')),
  add column if not exists discoverable boolean not null default true;

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_no_self check (blocker_id <> blocked_id)
);
alter table public.user_blocks enable row level security;
drop policy if exists "Users can view their own blocks" on public.user_blocks;
create policy "Users can view their own blocks" on public.user_blocks
  for select to authenticated using (auth.uid() = blocker_id);
drop policy if exists "Users can block accounts" on public.user_blocks;
create policy "Users can block accounts" on public.user_blocks
  for insert to authenticated with check (auth.uid() = blocker_id and blocker_id <> blocked_id);
drop policy if exists "Users can unblock accounts" on public.user_blocks;
create policy "Users can unblock accounts" on public.user_blocks
  for delete to authenticated using (auth.uid() = blocker_id);

create table if not exists public.profile_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 500),
  created_at timestamptz not null default now(),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  constraint profile_reports_no_self check (reporter_id <> reported_user_id)
);
alter table public.profile_reports enable row level security;
drop policy if exists "Users can submit profile reports" on public.profile_reports;
create policy "Users can submit profile reports" on public.profile_reports
  for insert to authenticated with check (auth.uid() = reporter_id and reporter_id <> reported_user_id);
drop policy if exists "Users can view their own submitted reports" on public.profile_reports;
create policy "Users can view their own submitted reports" on public.profile_reports
  for select to authenticated using (auth.uid() = reporter_id);

create index if not exists user_blocks_blocked_idx on public.user_blocks(blocked_id);
create index if not exists profile_reports_reported_idx on public.profile_reports(reported_user_id, created_at desc);

-- Restrictive guards compose with the existing owner/public policies.
-- A private profile is visible only to its owner; blocked creators are hidden
-- from the blocker. These guards do not grant access by themselves.
drop policy if exists "Profile visibility and block guard" on public.profiles;
create policy "Profile visibility and block guard" on public.profiles
  as restrictive for select to anon, authenticated
  using (
    auth.uid() = id
    or (
      profile_visibility = 'public'
      and discoverable = true
      and not exists (
        select 1 from public.user_blocks b
        where b.blocker_id = auth.uid() and b.blocked_id = profiles.id
      )
    )
  );

drop policy if exists "Creator post profile visibility and block guard" on public.creator_posts;
create policy "Creator post profile visibility and block guard" on public.creator_posts
  as restrictive for select to anon, authenticated
  using (
    auth.uid() = user_id
    or (
      exists (
        select 1 from public.profiles p
        where p.id = creator_posts.user_id
          and p.profile_visibility = 'public'
          and p.discoverable = true
      )
      and not exists (
        select 1 from public.user_blocks b
        where b.blocker_id = auth.uid() and b.blocked_id = creator_posts.user_id
      )
    )
  );

-- Explicit Data API grants: row access remains constrained by the RLS policies.
grant select on public.user_blocks to anon;
grant select, insert, delete on public.user_blocks to authenticated;
grant select, insert on public.profile_reports to authenticated;
