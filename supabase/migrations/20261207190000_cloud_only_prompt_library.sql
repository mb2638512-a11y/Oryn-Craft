-- Cloud-only prompt library. All prompt records live in the shared Supabase project.
create table if not exists public.prompt_library (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  prompt_body text not null default '',
  category text not null default 'AI',
  tags text[] not null default '{}',
  negative_prompt text not null default '',
  attachments jsonb not null default '[]'::jsonb,
  collection text not null default '',
  is_favorite boolean not null default false,
  usage_count integer not null default 0 check (usage_count >= 0),
  last_used_at timestamptz,
  status text not null default 'draft' check (status in ('draft','published')),
  published_post_id uuid references public.creator_posts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint prompt_library_attachments_array check (jsonb_typeof(attachments) = 'array')
);

create index if not exists prompt_library_owner_updated_idx
  on public.prompt_library(owner_id, updated_at desc);
create index if not exists prompt_library_owner_category_idx
  on public.prompt_library(owner_id, category);
create index if not exists prompt_library_owner_collection_idx
  on public.prompt_library(owner_id, collection);

alter table public.prompt_library enable row level security;
grant select, insert, update, delete on public.prompt_library to authenticated;

drop policy if exists "Users can read their own cloud prompts" on public.prompt_library;
create policy "Users can read their own cloud prompts"
  on public.prompt_library for select to authenticated
  using ((select auth.uid()) = owner_id);
drop policy if exists "Users can create their own cloud prompts" on public.prompt_library;
create policy "Users can create their own cloud prompts"
  on public.prompt_library for insert to authenticated
  with check ((select auth.uid()) = owner_id);
drop policy if exists "Users can update their own cloud prompts" on public.prompt_library;
create policy "Users can update their own cloud prompts"
  on public.prompt_library for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
drop policy if exists "Users can delete their own cloud prompts" on public.prompt_library;
create policy "Users can delete their own cloud prompts"
  on public.prompt_library for delete to authenticated
  using ((select auth.uid()) = owner_id);

create table if not exists public.prompt_library_versions (
  id uuid primary key default gen_random_uuid(),
  prompt_id uuid not null references public.prompt_library(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  prompt_body text not null,
  category text not null,
  tags text[] not null default '{}',
  negative_prompt text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists prompt_library_versions_prompt_created_idx
  on public.prompt_library_versions(prompt_id, created_at desc);
alter table public.prompt_library_versions enable row level security;
grant select, insert, delete on public.prompt_library_versions to authenticated;
drop policy if exists "Users can read their own prompt versions" on public.prompt_library_versions;
create policy "Users can read their own prompt versions"
  on public.prompt_library_versions for select to authenticated
  using ((select auth.uid()) = owner_id);
drop policy if exists "Users can create their own prompt versions" on public.prompt_library_versions;
create policy "Users can create their own prompt versions"
  on public.prompt_library_versions for insert to authenticated
  with check ((select auth.uid()) = owner_id);
drop policy if exists "Users can delete their own prompt versions" on public.prompt_library_versions;
create policy "Users can delete their own prompt versions"
  on public.prompt_library_versions for delete to authenticated
  using ((select auth.uid()) = owner_id);

create or replace function public.publish_library_prompt(p_prompt_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_prompt public.prompt_library%rowtype;
  v_post_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  select * into v_prompt from public.prompt_library
    where id = p_prompt_id and owner_id = v_user_id for update;
  if not found then raise exception 'Prompt not found'; end if;
  if v_prompt.published_post_id is null then
    insert into public.creator_posts(user_id,title,prompt_body,category,tags,negative_prompt,media,visibility)
    values(v_user_id,v_prompt.title,v_prompt.prompt_body,v_prompt.category,v_prompt.tags,
      nullif(v_prompt.negative_prompt,''),v_prompt.attachments,'public')
    returning id into v_post_id;
  else
    v_post_id := v_prompt.published_post_id;
    update public.creator_posts set title=v_prompt.title,prompt_body=v_prompt.prompt_body,
      category=v_prompt.category,tags=v_prompt.tags,
      negative_prompt=nullif(v_prompt.negative_prompt,''),media=v_prompt.attachments,
      visibility='public',updated_at=now()
    where id=v_post_id and user_id=v_user_id;
    if not found then
      insert into public.creator_posts(user_id,title,prompt_body,category,tags,negative_prompt,media,visibility)
      values(v_user_id,v_prompt.title,v_prompt.prompt_body,v_prompt.category,v_prompt.tags,
        nullif(v_prompt.negative_prompt,''),v_prompt.attachments,'public')
      returning id into v_post_id;
    end if;
  end if;
  update public.prompt_library set status='published',published_post_id=v_post_id,updated_at=now()
    where id=p_prompt_id and owner_id=v_user_id;
  return v_post_id;
end;
$$;
revoke all on function public.publish_library_prompt(uuid) from public;
grant execute on function public.publish_library_prompt(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname='supabase_realtime' and schemaname='public' and tablename='prompt_library'
    ) then
      alter publication supabase_realtime add table public.prompt_library;
    end if;
  end if;
end $$;
