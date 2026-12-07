-- Limo Chat 2.22.5: admin-managed scheduled App Center promotional slides.
-- Additive only: does not modify or remove existing user/app data.

create table if not exists public.limo_app_ads (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  image_path text not null unique,
  target_url text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  display_seconds smallint not null default 6 check (display_seconds between 3 and 30),
  sort_order integer not null default 100 check (sort_order between 0 and 9999),
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint limo_app_ads_valid_window check (ends_at > starts_at),
  constraint limo_app_ads_valid_url check (target_url is null or target_url ~* '^https?://')
);

create index if not exists limo_app_ads_schedule_idx
  on public.limo_app_ads(is_active, starts_at, ends_at, sort_order);

alter table public.limo_app_ads enable row level security;

drop policy if exists limo_app_ads_public_active_read on public.limo_app_ads;
create policy limo_app_ads_public_active_read
  on public.limo_app_ads for select to anon, authenticated
  using (
    (is_active and starts_at <= now() and ends_at > now())
    or public.limo_is_admin()
  );

drop policy if exists limo_app_ads_admin_insert on public.limo_app_ads;
create policy limo_app_ads_admin_insert
  on public.limo_app_ads for insert to authenticated
  with check (public.limo_is_admin() and (created_by is null or created_by = auth.uid()));

drop policy if exists limo_app_ads_admin_update on public.limo_app_ads;
create policy limo_app_ads_admin_update
  on public.limo_app_ads for update to authenticated
  using (public.limo_is_admin())
  with check (public.limo_is_admin());

drop policy if exists limo_app_ads_admin_delete on public.limo_app_ads;
create policy limo_app_ads_admin_delete
  on public.limo_app_ads for delete to authenticated
  using (public.limo_is_admin());

grant select on public.limo_app_ads to anon, authenticated;
grant insert, update, delete on public.limo_app_ads to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('limo-app-ads', 'limo-app-ads', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists limo_app_ads_public_image_read on storage.objects;
create policy limo_app_ads_public_image_read
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'limo-app-ads');

drop policy if exists limo_app_ads_admin_image_insert on storage.objects;
create policy limo_app_ads_admin_image_insert
  on storage.objects for insert to authenticated
  with check (bucket_id = 'limo-app-ads' and public.limo_is_admin());

drop policy if exists limo_app_ads_admin_image_delete on storage.objects;
create policy limo_app_ads_admin_image_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'limo-app-ads' and public.limo_is_admin());

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'limo_app_ads'
     ) then
    alter publication supabase_realtime add table public.limo_app_ads;
  end if;
end;
$$;

insert into public.limo_schema_migrations(version, notes)
values ('2.22.5', 'Add admin-managed scheduled App Center promotional slides and public image bucket; additive.')
on conflict (version) do nothing;
