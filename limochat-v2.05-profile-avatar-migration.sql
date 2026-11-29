-- LIMO CHAT 2.05 FIX PACK — Premium custom profile avatars
-- Run AFTER limochat-v2.05-migration.sql and after migrations 2.01-2.04.
-- Additive and repeat-safe. Back up the project before applying.
begin;

-- Public bucket is intentional: avatar_url is a public profile field and must
-- render for other signed-in users and in public message notifications.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-avatars',
  'profile-avatars',
  true,
  2097152,
  array['image/jpeg','image/png','image/webp']::text[]
)
on conflict (id) do update
set public = true,
    file_size_limit = 2097152,
    allowed_mime_types = array['image/jpeg','image/png','image/webp']::text[];

-- Anyone may read public profile images; only authenticated users can upload
-- into their own UUID folder, and the database enforces active Premium status.
drop policy if exists limo_profile_avatars_public_read on storage.objects;
create policy limo_profile_avatars_public_read
on storage.objects for select to public
using (bucket_id = 'profile-avatars');

drop policy if exists limo_profile_avatars_insert_premium_self on storage.objects;
create policy limo_profile_avatars_insert_premium_self
on storage.objects for insert to authenticated
with check (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.is_premium = true
      and (p.premium_expires_at is null or p.premium_expires_at > now())
  )
);

drop policy if exists limo_profile_avatars_delete_self on storage.objects;
create policy limo_profile_avatars_delete_self
on storage.objects for delete to authenticated
using (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

insert into public.limo_schema_migrations(version, notes)
values ('2.05-profile-avatars', 'Premium-only custom profile avatar storage with per-user folder RLS and public avatar reads')
on conflict (version) do update set notes = excluded.notes;

commit;
