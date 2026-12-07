-- Public RPC wrappers must execute with the owner privileges needed to call
-- the private SECURITY DEFINER implementations. The private implementations
-- still enforce Firebase identity, ownership and post visibility.
create or replace function public.record_creator_post_view(p_post_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.record_creator_post_view(p_post_id);
$$;

create or replace function public.record_creator_post_copy(p_post_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.record_creator_post_copy(p_post_id);
$$;

create or replace function public.get_creator_post_metrics(p_post_ids uuid[])
returns table(post_id uuid, view_count bigint, copy_count bigint, unique_copiers bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select * from private.get_creator_post_metrics(p_post_ids);
$$;

revoke all on function public.record_creator_post_view(uuid) from public, anon;
revoke all on function public.record_creator_post_copy(uuid) from public, anon;
revoke all on function public.get_creator_post_metrics(uuid[]) from public, anon;
grant execute on function public.record_creator_post_view(uuid) to authenticated;
grant execute on function public.record_creator_post_copy(uuid) to authenticated;
grant execute on function public.get_creator_post_metrics(uuid[]) to authenticated;
