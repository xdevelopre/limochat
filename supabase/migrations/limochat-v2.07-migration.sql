-- Limo Chat 2.07: media, official profiles, notifications, and cleanup hardening
-- Additive only: no user/chat/message data is dropped.

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('profile-avatars','profile-avatars',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists profile_avatars_read on storage.objects;
drop policy if exists profile_avatars_insert_own on storage.objects;
drop policy if exists profile_avatars_update_own on storage.objects;
drop policy if exists profile_avatars_delete_own on storage.objects;
create policy profile_avatars_read on storage.objects for select to authenticated using (bucket_id='profile-avatars');
create policy profile_avatars_insert_own on storage.objects for insert to authenticated with check (
  bucket_id='profile-avatars' and owner_id=(select auth.uid())::text and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy profile_avatars_update_own on storage.objects for update to authenticated using (
  bucket_id='profile-avatars' and owner_id=(select auth.uid())::text and (storage.foldername(name))[1]=(select auth.uid())::text
) with check (
  bucket_id='profile-avatars' and owner_id=(select auth.uid())::text and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy profile_avatars_delete_own on storage.objects for delete to authenticated using (
  bucket_id='profile-avatars' and owner_id=(select auth.uid())::text and (storage.foldername(name))[1]=(select auth.uid())::text
);

drop policy if exists chat_media_audio_insert_authenticated on storage.objects;
create policy chat_media_audio_insert_authenticated on storage.objects for insert to authenticated with check (
  bucket_id='chat-media' and owner_id=(select auth.uid())::text
  and (storage.foldername(name))[2]=(select auth.uid())::text
  and lower(storage.extension(name)) in ('webm','ogg','m4a','mp3','aac','mp4')
  and ((storage.foldername(name))[1]='global' or (
    (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and (limo_is_chat_member(((storage.foldername(name))[1])::uuid) or limo_is_room_member(((storage.foldername(name))[1])::uuid))
  ))
);

create table if not exists public.limo_official_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  badge_label text not null default 'رسمی',
  verified_at timestamptz not null default now()
);
alter table public.limo_official_accounts enable row level security;
drop policy if exists limo_official_accounts_read on public.limo_official_accounts;
create policy limo_official_accounts_read on public.limo_official_accounts for select to authenticated using (true);
revoke all on public.limo_official_accounts from anon,authenticated;
grant select on public.limo_official_accounts to authenticated;
insert into public.limo_official_accounts(user_id,badge_label)
select id,case lower(username) when 'developer' then 'توسعه‌دهنده رسمی' when 'admin' then 'مدیریت رسمی' when 'reports' then 'گزارش‌های رسمی' else 'رسمی' end
from public.profiles where lower(username) in ('developer','admin','reports')
on conflict (user_id) do update set badge_label=excluded.badge_label;

create table if not exists public.limo_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'message' check (kind in ('message','call','system')),
  title text not null, body text not null default '',
  actor_id uuid references public.profiles(id) on delete set null,
  entity_type text, entity_id uuid,
  created_at timestamptz not null default now(), read_at timestamptz
);
create index if not exists limo_notifications_user_created_idx on public.limo_notifications(user_id,created_at desc);
create index if not exists calls_callee_status_created_idx on public.calls(callee_id,status,created_at desc);
alter table public.limo_notifications enable row level security;
drop policy if exists limo_notifications_read_own on public.limo_notifications;
drop policy if exists limo_notifications_update_own on public.limo_notifications;
create policy limo_notifications_read_own on public.limo_notifications for select to authenticated using (user_id=(select auth.uid()));
create policy limo_notifications_update_own on public.limo_notifications for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
revoke all on public.limo_notifications from anon,authenticated;
grant select on public.limo_notifications to authenticated;
grant update(read_at) on public.limo_notifications to authenticated;

create or replace function public.limo_notify_private_message()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.sender_id is null or new.chat_id is null then return new; end if;
  insert into public.limo_notifications(user_id,kind,title,body,actor_id,entity_type,entity_id)
  select cm.user_id,'message',coalesce(nullif(new.sender_name,''),'پیام جدید'),
    case when coalesce(new.text,'')<>'' then left(new.text,180)
      when new.attachment_type='audio' then 'پیام صوتی' when new.attachment_type='video' then 'ویدئو'
      when new.attachment_path is not null or new.image_path is not null then 'رسانهٔ پیوست‌شده' else 'پیام جدید' end,
    new.sender_id,'chat',new.chat_id
  from public.chat_members cm where cm.chat_id=new.chat_id and cm.user_id<>new.sender_id;
  return new;
end $$;
create or replace function public.limo_notify_incoming_call()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.callee_id is not null and new.caller_id is not null then
    insert into public.limo_notifications(user_id,kind,title,body,actor_id,entity_type,entity_id)
    values(new.callee_id,'call',coalesce(nullif(new.caller_name,''),'تماس ورودی'),'تماس صوتی ورودی',new.caller_id,'call',new.id);
  end if;
  return new;
end $$;
drop trigger if exists limo_notify_private_message_trigger on public.messages;
create trigger limo_notify_private_message_trigger after insert on public.messages for each row execute function public.limo_notify_private_message();
drop trigger if exists limo_notify_incoming_call_trigger on public.calls;
create trigger limo_notify_incoming_call_trigger after insert on public.calls for each row execute function public.limo_notify_incoming_call();
revoke all on function public.limo_notify_private_message() from public,anon,authenticated;
revoke all on function public.limo_notify_incoming_call() from public,anon,authenticated;

-- Storage metadata must only be changed through the Storage API. This cron removes expired message rows only.
create or replace function public.limo_cleanup_expired_media()
returns integer language plpgsql security definer set search_path=public as $$
declare v_count integer:=0;
begin
  delete from public.messages where expires_at is not null and expires_at<=now();
  get diagnostics v_count=row_count;
  delete from public.global_messages where expires_at is not null and expires_at<=now();
  delete from public.limo_room_messages where expires_at is not null and expires_at<=now();
  return v_count;
end $$;
revoke all on function public.limo_cleanup_expired_media() from public,anon,authenticated;
grant execute on function public.limo_cleanup_expired_media() to postgres,service_role;

insert into public.limo_schema_migrations(version,notes)
values ('2.07','Fix profile avatar storage, allow member-scoped voice uploads, official account badges, private/call notifications, and stop direct Storage table deletes')
on conflict (version) do nothing;
