-- Preserve existing UUID-based creator records while Firebase becomes the sole
-- identity provider. Firebase UIDs are mapped to the existing internal UUID.
-- This migration is additive and does not delete or rewrite existing user data.

create schema if not exists private;

create table if not exists private.firebase_user_mappings (
  firebase_uid text primary key,
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

revoke all on schema private from public, anon, authenticated;
revoke all on table private.firebase_user_mappings from public, anon, authenticated;

create or replace function public.get_or_create_app_user_id()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid text := auth.jwt() ->> 'sub';
  v_email text := auth.jwt() ->> 'email';
  v_email_verified boolean := coalesce((auth.jwt() ->> 'email_verified')::boolean, false);
  v_profile_id uuid;
  v_display_name text := nullif(auth.jwt() ->> 'name', '');
begin
  if v_uid is null or length(v_uid) = 0 then
    raise exception 'A verified Firebase identity is required.';
  end if;

  select m.profile_id into v_profile_id
  from private.firebase_user_mappings m
  where m.firebase_uid = v_uid;

  if v_profile_id is not null then
    return v_profile_id;
  end if;

  -- Link an existing Supabase-era profile only when Firebase has verified
  -- the same email address and the legacy Auth user still exists.
  if v_email_verified and v_email is not null then
    select u.id into v_profile_id
    from auth.users u
    where lower(u.email) = lower(v_email)
    order by u.created_at asc
    limit 1;
  end if;

  if v_profile_id is null then
    v_profile_id := gen_random_uuid();
  end if;

  insert into public.profiles (id, display_name)
  values (v_profile_id, coalesce(v_display_name, split_part(coalesce(v_email, 'creator'), '@', 1)))
  on conflict (id) do nothing;

  insert into private.firebase_user_mappings (firebase_uid, profile_id)
  values (v_uid, v_profile_id)
  on conflict (firebase_uid) do nothing;

  select m.profile_id into v_profile_id
  from private.firebase_user_mappings m
  where m.firebase_uid = v_uid;

  return v_profile_id;
end;
$$;

create or replace function public.current_app_user_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.profile_id
  from private.firebase_user_mappings m
  where m.firebase_uid = (auth.jwt() ->> 'sub')
$$;

revoke all on function public.get_or_create_app_user_id() from public, anon;
revoke all on function public.current_app_user_id() from public;
revoke all on function public.get_or_create_app_user_id() from public, anon;
grant execute on function public.get_or_create_app_user_id() to authenticated;
grant execute on function public.current_app_user_id() to anon, authenticated;

-- Rewrite existing RLS policies without changing their access logic. The helper
-- returns the legacy UUID identity associated with the signed-in Firebase UID.
do $$
declare
  p record;
  v_roles text;
  v_cmd text;
  v_using text;
  v_check text;
  v_mode text;
  v_sql text;
begin
  for p in
    select pol.oid, pol.polname, pol.polrelid, pol.polcmd, pol.polpermissive,
           pol.polroles, pg_get_expr(pol.polqual, pol.polrelid) as using_expr,
           pg_get_expr(pol.polwithcheck, pol.polrelid) as check_expr,
           ns.nspname, cls.relname
    from pg_policy pol
    join pg_class cls on cls.oid = pol.polrelid
    join pg_namespace ns on ns.oid = cls.relnamespace
    where ns.nspname in ('public', 'storage')
      and (
        coalesce(pg_get_expr(pol.polqual, pol.polrelid), '') like '%auth.uid()%'
        or coalesce(pg_get_expr(pol.polwithcheck, pol.polrelid), '') like '%auth.uid()%'
      )
  loop
    select string_agg(
      case when r.rolname is null then 'public' else quote_ident(r.rolname) end,
      ', '
    )
    into v_roles
    from unnest(p.polroles) role_oid
    left join pg_roles r on r.oid = role_oid;

    v_cmd := case p.polcmd
      when 'r' then 'SELECT'
      when 'a' then 'INSERT'
      when 'w' then 'UPDATE'
      when 'd' then 'DELETE'
      else 'ALL'
    end;
    v_mode := case when p.polpermissive then 'PERMISSIVE' else 'RESTRICTIVE' end;
    v_using := replace(p.using_expr, 'auth.uid()', 'public.current_app_user_id()');
    v_check := replace(p.check_expr, 'auth.uid()', 'public.current_app_user_id()');

    execute format('drop policy %I on %I.%I', p.polname, p.nspname, p.relname);
    v_sql := format(
      'create policy %I on %I.%I as %s for %s to %s',
      p.polname, p.nspname, p.relname, v_mode, v_cmd, v_roles
    );
    if v_using is not null then
      v_sql := v_sql || format(' using (%s)', v_using);
    end if;
    if v_check is not null then
      v_sql := v_sql || format(' with check (%s)', v_check);
    end if;
    execute v_sql;
  end loop;
end;
$$;

-- Update security-definer RPCs that used auth.uid() to use the same mapped
-- application identity, preserving their existing function logic.
do $$
declare
  f record;
  v_definition text;
begin
  for f in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and p.prokind = 'f'
      and pg_get_functiondef(p.oid) like '%auth.uid()%'
  loop
    v_definition := pg_get_functiondef(f.oid);
    execute replace(v_definition, 'auth.uid()', 'public.current_app_user_id()');
  end loop;
end;
$$;
