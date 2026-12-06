-- Keep profile safety RLS policies efficient at scale.
drop policy if exists "Users can view their own blocks" on public.user_blocks;
create policy "Users can view their own blocks" on public.user_blocks
  for select to authenticated using ((select auth.uid()) = blocker_id);
drop policy if exists "Users can block accounts" on public.user_blocks;
create policy "Users can block accounts" on public.user_blocks
  for insert to authenticated with check ((select auth.uid()) = blocker_id and blocker_id <> blocked_id);
drop policy if exists "Users can unblock accounts" on public.user_blocks;
create policy "Users can unblock accounts" on public.user_blocks
  for delete to authenticated using ((select auth.uid()) = blocker_id);
drop policy if exists "Users can submit profile reports" on public.profile_reports;
create policy "Users can submit profile reports" on public.profile_reports
  for insert to authenticated with check ((select auth.uid()) = reporter_id and reporter_id <> reported_user_id);
drop policy if exists "Users can view their own submitted reports" on public.profile_reports;
create policy "Users can view their own submitted reports" on public.profile_reports
  for select to authenticated using ((select auth.uid()) = reporter_id);
drop policy if exists "Profile visibility and block guard" on public.profiles;
create policy "Profile visibility and block guard" on public.profiles
  as restrictive for select to anon, authenticated
  using (
    (select auth.uid()) = id
    or (
      profile_visibility = 'public'
      and discoverable = true
      and not exists (
        select 1 from public.user_blocks b
        where b.blocker_id = (select auth.uid()) and b.blocked_id = profiles.id
      )
    )
  );
drop policy if exists "Creator post profile visibility and block guard" on public.creator_posts;
create policy "Creator post profile visibility and block guard" on public.creator_posts
  as restrictive for select to anon, authenticated
  using (
    (select auth.uid()) = user_id
    or (
      exists (
        select 1 from public.profiles p
        where p.id = creator_posts.user_id
          and p.profile_visibility = 'public'
          and p.discoverable = true
      )
      and not exists (
        select 1 from public.user_blocks b
        where b.blocker_id = (select auth.uid()) and b.blocked_id = creator_posts.user_id
      )
    )
  );
create index if not exists profile_reports_reporter_idx
  on public.profile_reports(reporter_id, created_at desc);
