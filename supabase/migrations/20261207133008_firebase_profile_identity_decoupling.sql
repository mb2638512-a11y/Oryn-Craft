-- Firebase is the sole identity provider. App-owned UUIDs now reference
-- public.profiles rather than Supabase Auth's internal auth.users table.
-- Preserve every existing UUID and all delete semantics while decoupling identity.
do $$
declare
  r record;
  v_columns text;
  v_delete text;
  v_update text;
begin
  -- Backfill profile rows for any legacy app data that references an Auth user
  -- but has no profile row yet. This preserves those existing relationships.
  for r in
    select c.conname, n.nspname, t.relname, a.attname
    from pg_constraint c
    join pg_class t on t.oid=c.conrelid
    join pg_namespace n on n.oid=t.relnamespace
    join unnest(c.conkey) with ordinality k(attnum,ord) on true
    join pg_attribute a on a.attrelid=t.oid and a.attnum=k.attnum
    where c.contype='f'
      and c.confrelid='auth.users'::regclass
      and n.nspname='public'
      and t.relname <> 'profiles'
  loop
    execute format(
      'insert into public.profiles (id, display_name)
       select distinct src.%1$I,
         coalesce(nullif(u.raw_user_meta_data->>''display_name'',''''),
                  nullif(u.raw_user_meta_data->>''name'',''''),
                  split_part(coalesce(u.email,''creator''),''@'',1))
       from %2$I.%3$I src
       join auth.users u on u.id=src.%1$I
       left join public.profiles p on p.id=src.%1$I
       where src.%1$I is not null and p.id is null
       on conflict (id) do nothing',
      r.attname, r.nspname, r.relname
    );
  end loop;

  -- Repoint every app FK from auth.users(id) to profiles(id), keeping the
  -- original ON DELETE and ON UPDATE actions. profiles.id itself is detached.
  for r in
    select c.oid, c.conname, n.nspname, t.relname, c.confdeltype, c.confupdtype,
           array_agg(a.attname order by k.ord) as column_names
    from pg_constraint c
    join pg_class t on t.oid=c.conrelid
    join pg_namespace n on n.oid=t.relnamespace
    join unnest(c.conkey) with ordinality k(attnum,ord) on true
    join pg_attribute a on a.attrelid=t.oid and a.attnum=k.attnum
    where c.contype='f'
      and c.confrelid='auth.users'::regclass
      and n.nspname='public'
    group by c.oid,c.conname,n.nspname,t.relname,c.confdeltype,c.confupdtype
  loop
    if r.relname='profiles' then
      execute format('alter table %I.%I drop constraint %I',r.nspname,r.relname,r.conname);
      continue;
    end if;

    select string_agg(quote_ident(x), ', ' order by ord)
      into v_columns
      from unnest(r.column_names) with ordinality q(x,ord);

    v_delete := case r.confdeltype
      when 'a' then 'NO ACTION' when 'r' then 'RESTRICT' when 'c' then 'CASCADE'
      when 'n' then 'SET NULL' when 'd' then 'SET DEFAULT' else 'NO ACTION' end;
    v_update := case r.confupdtype
      when 'a' then 'NO ACTION' when 'r' then 'RESTRICT' when 'c' then 'CASCADE'
      when 'n' then 'SET NULL' when 'd' then 'SET DEFAULT' else 'NO ACTION' end;

    execute format('alter table %I.%I drop constraint %I',r.nspname,r.relname,r.conname);
    execute format(
      'alter table %I.%I add constraint %I foreign key (%s) references public.profiles(id) on delete %s on update %s',
      r.nspname,r.relname,r.conname,v_columns,v_delete,v_update
    );
  end loop;
end;
$$;

comment on table public.profiles is
  'Application profiles keyed by internal UUIDs. Firebase UIDs are mapped through private.firebase_user_mappings; this table is independent of Supabase Auth.';
