-- Limo Chat 2.22.6: compressed voice guard and Telegram-style profile stories/posts.
-- Additive migration. Existing messages, profiles and media are preserved.

create or replace function public.limo_enforce_voice_attachment_size()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if lower(coalesce(new.attachment_type,''))='audio' then
    if new.attachment_path is null or coalesce(new.attachment_size,0)<1 or new.attachment_size>204800 then
      raise exception using errcode='22023',message='limo_voice_limit_200kb';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists limo_voice_size_guard on public.messages;
create trigger limo_voice_size_guard before insert or update of attachment_path,attachment_type,attachment_size on public.messages for each row execute function public.limo_enforce_voice_attachment_size();
drop trigger if exists limo_voice_size_guard on public.global_messages;
create trigger limo_voice_size_guard before insert or update of attachment_path,attachment_type,attachment_size on public.global_messages for each row execute function public.limo_enforce_voice_attachment_size();
drop trigger if exists limo_voice_size_guard on public.limo_room_messages;
create trigger limo_voice_size_guard before insert or update of attachment_path,attachment_type,attachment_size on public.limo_room_messages for each row execute function public.limo_enforce_voice_attachment_size();

drop policy if exists limo_chat_media_voice_200kb_limit on storage.objects;
create policy limo_chat_media_voice_200kb_limit on storage.objects as restrictive for insert to authenticated
with check (bucket_id<>'chat-media' or lower(coalesce(metadata->>'mimetype','')) not like 'audio/%' or (metadata->>'size' ~ '^[0-9]+$' and (metadata->>'size')::bigint between 1 and 204800));

create table if not exists public.limo_profile_content (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 content_type text not null check(content_type in ('story','post')),
 body text not null default '' check(char_length(body)<=3000),
 media_path text unique,
 media_type text check(media_type is null or media_type='image'),
 visibility text not null default 'public' check(visibility in ('public','private')),
 expires_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint limo_profile_content_has_payload check(char_length(btrim(body))>0 or media_path is not null),
 constraint limo_profile_content_expiry check((content_type='story' and expires_at is not null) or (content_type='post' and expires_at is null))
);
create index if not exists limo_profile_content_user_type_created_idx on public.limo_profile_content(user_id,content_type,created_at desc);
create index if not exists limo_profile_content_story_expiry_idx on public.limo_profile_content(expires_at) where content_type='story' and expires_at is not null;
alter table public.limo_profile_content enable row level security;

create or replace function public.limo_profile_content_author_guard()
returns trigger language plpgsql set search_path=public,storage,pg_temp as $$
begin
 if auth.uid() is null or new.user_id is distinct from auth.uid() then raise exception using errcode='42501',message='limo_profile_content_owner_only'; end if;
 if new.content_type='story' then
  if new.expires_at is null then new.expires_at:=now()+interval '24 hours'; end if;
  if new.expires_at<=now() or new.expires_at>now()+interval '24 hours 5 minutes' then raise exception using errcode='22023',message='limo_story_expiry_must_be_within_24_hours'; end if;
 else new.expires_at:=null;
 end if;
 if new.media_path is not null and (storage.foldername(new.media_path))[1]<>auth.uid()::text then raise exception using errcode='42501',message='limo_profile_media_path_owner_mismatch'; end if;
 if new.visibility='public' and not exists(select 1 from public.profiles p where p.id=auth.uid() and p.public_profile is true and not p.is_suspended) then raise exception using errcode='42501',message='limo_public_profile_required'; end if;
 return new;
end;
$$;
drop trigger if exists limo_profile_content_author_guard on public.limo_profile_content;
create trigger limo_profile_content_author_guard before insert or update on public.limo_profile_content for each row execute function public.limo_profile_content_author_guard();

drop policy if exists limo_profile_content_read_visible on public.limo_profile_content;
create policy limo_profile_content_read_visible on public.limo_profile_content for select to authenticated using(
 user_id=(select auth.uid()) or (visibility='public'
 and exists(select 1 from public.profiles p where p.id=limo_profile_content.user_id and p.public_profile is true and not p.is_suspended)
 and (content_type='post' or expires_at>now()))
);
drop policy if exists limo_profile_content_insert_owner on public.limo_profile_content;
create policy limo_profile_content_insert_owner on public.limo_profile_content for insert to authenticated with check(
 user_id=(select auth.uid()) and (visibility='private' or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.public_profile is true and not p.is_suspended))
);
drop policy if exists limo_profile_content_update_owner on public.limo_profile_content;
create policy limo_profile_content_update_owner on public.limo_profile_content for update to authenticated using(user_id=(select auth.uid())) with check(
 user_id=(select auth.uid()) and (visibility='private' or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.public_profile is true and not p.is_suspended))
);
drop policy if exists limo_profile_content_delete_owner on public.limo_profile_content;
create policy limo_profile_content_delete_owner on public.limo_profile_content for delete to authenticated using(user_id=(select auth.uid()));
grant select,insert,update,delete on public.limo_profile_content to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('limo-profile-content','limo-profile-content',false,524288,array['image/webp'])
on conflict(id) do update set public=false,file_size_limit=524288,allowed_mime_types=array['image/webp'];

drop policy if exists limo_profile_content_media_read on storage.objects;
create policy limo_profile_content_media_read on storage.objects for select to authenticated using(
 bucket_id='limo-profile-content' and (owner_id=(select auth.uid())::text or exists(
  select 1 from public.limo_profile_content c join public.profiles p on p.id=c.user_id
  where c.media_path=storage.objects.name and c.visibility='public' and p.public_profile is true and not p.is_suspended
  and (c.content_type='post' or c.expires_at>now())
 ))
);
drop policy if exists limo_profile_content_media_insert on storage.objects;
create policy limo_profile_content_media_insert on storage.objects for insert to authenticated with check(
 bucket_id='limo-profile-content' and owner_id=(select auth.uid())::text
 and (storage.foldername(name))[1]=(select auth.uid())::text
 and lower(coalesce(metadata->>'mimetype',''))='image/webp'
 and metadata->>'size' ~ '^[0-9]+$' and (metadata->>'size')::bigint between 1 and 524288
);
drop policy if exists limo_profile_content_media_delete on storage.objects;
create policy limo_profile_content_media_delete on storage.objects for delete to authenticated using(
 bucket_id='limo-profile-content' and owner_id=(select auth.uid())::text and (storage.foldername(name))[1]=(select auth.uid())::text
);

do $$
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='limo_profile_content') then
  alter publication supabase_realtime add table public.limo_profile_content;
 end if;
end;
$$;
insert into public.limo_schema_migrations(version,notes)
values('2.22.6','Enforce compressed voice messages up to 200 KiB and add private RLS-backed profile stories/posts.')
on conflict(version) do nothing;
