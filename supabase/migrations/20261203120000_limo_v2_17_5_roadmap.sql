-- LimoChat 2.17.5 roadmap features
-- Additive only: Saved Messages, Calendar, Premium Stories, video call metadata,
-- admin-only usage reporting and admin-controlled public brand logo.
begin;

create table if not exists public.limo_saved_messages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  chat_id text not null default '',
  source_message_id text,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  source_kind text not null default 'text' check (source_kind in ('text','note','image','video','audio')),
  created_at timestamptz not null default now()
);
create index if not exists limo_saved_messages_owner_created_idx
  on public.limo_saved_messages(owner_id, created_at desc);
alter table public.limo_saved_messages enable row level security;
drop policy if exists limo_saved_messages_read_self on public.limo_saved_messages;
drop policy if exists limo_saved_messages_insert_self on public.limo_saved_messages;
drop policy if exists limo_saved_messages_delete_self on public.limo_saved_messages;
create policy limo_saved_messages_read_self on public.limo_saved_messages
  for select to authenticated using (owner_id = (select auth.uid()));
create policy limo_saved_messages_insert_self on public.limo_saved_messages
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy limo_saved_messages_delete_self on public.limo_saved_messages
  for delete to authenticated using (owner_id = (select auth.uid()));
grant select, insert, delete on public.limo_saved_messages to authenticated;

create table if not exists public.limo_calendar_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  notes text not null default '' check (char_length(notes) <= 2000),
  starts_at timestamptz not null,
  remind_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists limo_calendar_events_owner_start_idx
  on public.limo_calendar_events(owner_id, starts_at);
create index if not exists limo_calendar_events_remind_idx
  on public.limo_calendar_events(remind_at) where remind_at is not null;
alter table public.limo_calendar_events enable row level security;
drop policy if exists limo_calendar_events_read_self on public.limo_calendar_events;
drop policy if exists limo_calendar_events_insert_self on public.limo_calendar_events;
drop policy if exists limo_calendar_events_update_self on public.limo_calendar_events;
drop policy if exists limo_calendar_events_delete_self on public.limo_calendar_events;
create policy limo_calendar_events_read_self on public.limo_calendar_events
  for select to authenticated using (owner_id = (select auth.uid()));
create policy limo_calendar_events_insert_self on public.limo_calendar_events
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy limo_calendar_events_update_self on public.limo_calendar_events
  for update to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy limo_calendar_events_delete_self on public.limo_calendar_events
  for delete to authenticated using (owner_id = (select auth.uid()));
grant select, insert, update, delete on public.limo_calendar_events to authenticated;

create table if not exists public.limo_world_stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 1000),
  image_url text check (image_url is null or image_url ~ '^https://'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint limo_world_stories_content_check check (char_length(btrim(body)) > 0 or image_url is not null)
);
create index if not exists limo_world_stories_expiry_idx
  on public.limo_world_stories(expires_at desc);
alter table public.limo_world_stories enable row level security;
drop policy if exists limo_world_stories_read_active on public.limo_world_stories;
drop policy if exists limo_world_stories_insert_premium on public.limo_world_stories;
drop policy if exists limo_world_stories_delete_self on public.limo_world_stories;
create policy limo_world_stories_read_active on public.limo_world_stories
  for select to authenticated using (expires_at > now());
create policy limo_world_stories_insert_premium on public.limo_world_stories
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.is_premium = true
        and (p.premium_expires_at is null or p.premium_expires_at > now())
    )
    and created_at <= now() + interval '1 minute'
    and expires_at > now()
    and expires_at <= now() + interval '24 hours'
  );
create policy limo_world_stories_delete_self on public.limo_world_stories
  for delete to authenticated using (author_id = (select auth.uid()));
grant select, insert, delete on public.limo_world_stories to authenticated;

-- Premium-only publishing is enforced at the database layer, not just in the UI.
drop policy if exists limo_world_posts_insert_self on public.limo_world_posts;
create policy limo_world_posts_insert_self on public.limo_world_posts
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.is_premium = true
        and (p.premium_expires_at is null or p.premium_expires_at > now())
    )
  );

-- Extend existing one-to-one call signaling; older calls remain audio by default.
alter table public.calls add column if not exists call_type text not null default 'audio';
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.calls'::regclass
      and conname = 'calls_call_type_allowed'
  ) then
    alter table public.calls add constraint calls_call_type_allowed
      check (call_type in ('audio','video'));
  end if;
end $$;

create table if not exists public.limo_app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
alter table public.limo_app_settings enable row level security;
drop policy if exists limo_app_settings_public_brand_read on public.limo_app_settings;
create policy limo_app_settings_public_brand_read on public.limo_app_settings
  for select to anon, authenticated using (key = 'brand_logo');
grant select on public.limo_app_settings to anon, authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('limo-brand-assets','limo-brand-assets',true,1048576,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists limo_brand_assets_public_read on storage.objects;
drop policy if exists limo_brand_assets_admin_insert on storage.objects;
drop policy if exists limo_brand_assets_admin_update on storage.objects;
drop policy if exists limo_brand_assets_admin_delete on storage.objects;
create policy limo_brand_assets_public_read on storage.objects
  for select to public using (bucket_id = 'limo-brand-assets');
create policy limo_brand_assets_admin_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'limo-brand-assets'
    and exists (select 1 from public.limo_admins a where a.user_id = (select auth.uid()))
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy limo_brand_assets_admin_update on storage.objects
  for update to authenticated using (
    bucket_id = 'limo-brand-assets'
    and exists (select 1 from public.limo_admins a where a.user_id = (select auth.uid()))
    and (storage.foldername(name))[1] = (select auth.uid())::text
  ) with check (
    bucket_id = 'limo-brand-assets'
    and exists (select 1 from public.limo_admins a where a.user_id = (select auth.uid()))
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy limo_brand_assets_admin_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'limo-brand-assets'
    and exists (select 1 from public.limo_admins a where a.user_id = (select auth.uid()))
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create or replace function public.limo_admin_set_brand_logo(p_logo_path text)
returns jsonb
language plpgsql
security definer
set search_path = public, storage, auth
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.limo_admins where user_id = v_uid) then
    raise exception 'ADMIN_ONLY';
  end if;
  if p_logo_path is null
     or p_logo_path !~ ('^' || v_uid::text || '/[A-Za-z0-9._-]+\.(png|jpg|jpeg|webp)$')
     or position('..' in p_logo_path) > 0 then
    raise exception 'INVALID_LOGO_PATH';
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'limo-brand-assets' and name = p_logo_path
  ) then
    raise exception 'LOGO_OBJECT_NOT_FOUND';
  end if;
  insert into public.limo_app_settings(key,value,updated_at,updated_by)
  values ('brand_logo',jsonb_build_object('path',p_logo_path),now(),v_uid)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = v_uid;
  return jsonb_build_object('ok',true,'path',p_logo_path);
end;
$$;
revoke all on function public.limo_admin_set_brand_logo(text) from public, anon;
grant execute on function public.limo_admin_set_brand_logo(text) to authenticated;

create or replace function public.limo_admin_get_usage()
returns jsonb
language plpgsql
security definer
set search_path = public, storage, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_db_bytes bigint;
  v_storage_bytes bigint;
  v_storage_objects bigint;
begin
  if v_uid is null or not exists (select 1 from public.limo_admins where user_id = v_uid) then
    raise exception 'ADMIN_ONLY';
  end if;
  v_db_bytes := pg_database_size(current_database());
  select count(*),
         coalesce(sum(case
           when coalesce(metadata->>'size','') ~ '^[0-9]+$' then (metadata->>'size')::bigint
           else 0 end),0)
    into v_storage_objects,v_storage_bytes
  from storage.objects;
  return jsonb_build_object(
    'database_bytes',v_db_bytes,
    'storage_bytes',v_storage_bytes,
    'storage_objects',v_storage_objects
  );
end;
$$;
revoke all on function public.limo_admin_get_usage() from public, anon;
grant execute on function public.limo_admin_get_usage() to authenticated;

insert into public.limo_schema_migrations(version,notes)
values ('2.17.5','Saved Messages, Calendar, Premium-only Stories and World posts, one-to-one video call metadata, admin-only storage/database usage and logo management.')
on conflict (version) do nothing;

commit;
