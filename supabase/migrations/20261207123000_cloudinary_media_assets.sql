-- Cloudinary asset ownership and metadata. Media bytes stay in Cloudinary, never Postgres.
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null default 'cloudinary' check (provider = 'cloudinary'),
  public_id text not null unique,
  resource_type text not null check (resource_type in ('image', 'video', 'raw')),
  delivery_url text not null,
  folder text not null,
  original_filename text,
  content_type text,
  bytes bigint not null default 0 check (bytes >= 0),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  duration numeric check (duration is null or duration >= 0),
  created_at timestamptz not null default now()
);

create index if not exists media_assets_owner_created_idx
  on public.media_assets (owner_id, created_at desc);
create index if not exists media_assets_owner_folder_idx
  on public.media_assets (owner_id, folder);

alter table public.media_assets enable row level security;

grant select, insert, delete on public.media_assets to authenticated;

drop policy if exists "Users can view their own media assets" on public.media_assets;
create policy "Users can view their own media assets"
  on public.media_assets for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Users can register their own media assets" on public.media_assets;
create policy "Users can register their own media assets"
  on public.media_assets for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Users can delete their own media asset records" on public.media_assets;
create policy "Users can delete their own media asset records"
  on public.media_assets for delete to authenticated
  using ((select auth.uid()) = owner_id);
