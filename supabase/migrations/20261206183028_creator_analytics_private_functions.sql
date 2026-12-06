-- Keep privileged analytics implementation outside the exposed public API schema.
-- Public RPC entry points remain SECURITY INVOKER wrappers for the mobile client.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.record_creator_post_view(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare owner_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to record a post view.'; end if;
  select user_id into owner_id from public.creator_posts
  where id = p_post_id and visibility in ('public','unlisted');
  if owner_id is null then raise exception 'Post not found or not viewable.'; end if;
  if owner_id <> auth.uid() then
    insert into public.post_views(post_id, viewer_id) values (p_post_id, auth.uid())
    on conflict (post_id, viewer_id) do update set viewed_at = excluded.viewed_at;
  end if;
end;
$function$;

create or replace function private.record_creator_post_copy(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare owner_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to copy a creator prompt.'; end if;
  select user_id into owner_id from public.creator_posts
  where id = p_post_id and visibility in ('public','unlisted');
  if owner_id is null then raise exception 'Post not found or not copyable.'; end if;
  if owner_id <> auth.uid() then
    insert into public.post_copies(post_id, user_id) values (p_post_id, auth.uid());
  end if;
end;
$function$;

create or replace function private.get_creator_post_metrics(p_post_ids uuid[])
returns table(post_id uuid, view_count bigint, copy_count bigint, unique_copiers bigint)
language sql
stable
security definer
set search_path to ''
as $function$
  select p.id,
    (select count(*) from public.post_views v where v.post_id = p.id) as view_count,
    (select count(*) from public.post_copies c where c.post_id = p.id) as copy_count,
    (select count(distinct c.user_id) from public.post_copies c where c.post_id = p.id) as unique_copiers
  from public.creator_posts p
  where p.id = any(p_post_ids)
    and (p.visibility in ('public','unlisted') or p.user_id = auth.uid())
    and auth.uid() is not null;
$function$;

revoke all on function private.record_creator_post_view(uuid) from public, anon;
revoke all on function private.record_creator_post_copy(uuid) from public, anon;
revoke all on function private.get_creator_post_metrics(uuid[]) from public, anon;
grant execute on function private.record_creator_post_view(uuid) to authenticated;
grant execute on function private.record_creator_post_copy(uuid) to authenticated;
grant execute on function private.get_creator_post_metrics(uuid[]) to authenticated;

create or replace function public.record_creator_post_view(p_post_id uuid)
returns void language sql security invoker set search_path to ''
as $function$ select private.record_creator_post_view(p_post_id); $function$;

create or replace function public.record_creator_post_copy(p_post_id uuid)
returns void language sql security invoker set search_path to ''
as $function$ select private.record_creator_post_copy(p_post_id); $function$;

create or replace function public.get_creator_post_metrics(p_post_ids uuid[])
returns table(post_id uuid, view_count bigint, copy_count bigint, unique_copiers bigint)
language sql stable security invoker set search_path to ''
as $function$ select * from private.get_creator_post_metrics(p_post_ids); $function$;

revoke all on function public.record_creator_post_view(uuid) from public, anon;
revoke all on function public.record_creator_post_copy(uuid) from public, anon;
revoke all on function public.get_creator_post_metrics(uuid[]) from public, anon;
grant execute on function public.record_creator_post_view(uuid) to authenticated;
grant execute on function public.record_creator_post_copy(uuid) to authenticated;
grant execute on function public.get_creator_post_metrics(uuid[]) to authenticated;
