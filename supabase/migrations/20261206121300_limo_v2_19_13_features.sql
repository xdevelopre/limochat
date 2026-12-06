begin;

alter table public.reports
  add column if not exists message_ids uuid[] not null default '{}'::uuid[],
  add column if not exists source_scope text not null default 'private';
alter table public.global_messages
  add column if not exists moderation_status text not null default 'approved';

alter table public.messages drop constraint if exists messages_have_content;
alter table public.messages add constraint messages_have_content
  check (char_length(text) > 0 or image_path is not null or attachment_path is not null) not valid;
alter table public.global_messages drop constraint if exists global_messages_have_content;
alter table public.global_messages add constraint global_messages_have_content
  check (char_length(text) > 0 or image_path is not null or attachment_path is not null) not valid;
alter table public.messages drop constraint if exists messages_image_size_check;
alter table public.messages add constraint messages_image_size_check
  check (image_size is null or image_size <= 5242880) not valid;
alter table public.global_messages drop constraint if exists global_messages_image_size_check;
alter table public.global_messages add constraint global_messages_image_size_check
  check (image_size is null or image_size <= 5242880) not valid;
alter table public.global_messages drop constraint if exists global_messages_moderation_status_check;
alter table public.global_messages add constraint global_messages_moderation_status_check
  check (moderation_status in ('approved','pending','rejected')) not valid;
alter table public.reports drop constraint if exists reports_message_ids_count_check;
alter table public.reports add constraint reports_message_ids_count_check
  check (type <> 'message' or cardinality(message_ids) between 1 and 5) not valid;
alter table public.reports drop constraint if exists reports_source_scope_check;
alter table public.reports add constraint reports_source_scope_check
  check (source_scope in ('private','global')) not valid;

create or replace function public.limo_contains_blocked_word(p_text text)
returns boolean language plpgsql immutable set search_path=pg_catalog,public as $$
declare
  v text := lower(coalesce(p_text,''));
  w text;
  blocked text[] := array['احمق','بیشعور','کثافت','عوضی','حرومزاده','حرامزاده','گمشو','خفهشو','بیناموس'];
begin
  v:=replace(v,'ي','ی'); v:=replace(v,'ك','ک'); v:=replace(v,'ۀ','ه'); v:=replace(v,'ة','ه');
  v:=replace(v,'‌',''); v:=replace(v,'ـ','');
  v:=regexp_replace(v,'[[:space:][:punct:]_]+','','g');
  foreach w in array blocked loop
    if position(w in v)>0 then return true; end if;
  end loop;
  return false;
end;
$$;

create or replace function public.limo_guard_message_content()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare
  row_data jsonb;
  attachment_size_bytes bigint := 0;
  image_size_bytes bigint := 0;
  is_premium_account boolean := false;
  now_utc timestamptz := now();
  max_attachment_bytes bigint;
  max_image_bytes bigint;
begin
  if public.limo_contains_blocked_word(coalesce(new.text,'')) then
    raise exception using errcode='P0001',message='limo_profanity_filter';
  end if;
  row_data:=to_jsonb(new);
  attachment_size_bytes:=coalesce(nullif(row_data->>'attachment_size','')::bigint,0);
  image_size_bytes:=coalesce(nullif(row_data->>'image_size','')::bigint,0);
  if coalesce(row_data->>'attachment_path','')<>'' and attachment_size_bytes<=0 then
    raise exception using errcode='22023',message='limo_attachment_size_missing';
  end if;
  if coalesce(row_data->>'image_path','')<>'' and image_size_bytes<=0 then
    raise exception using errcode='22023',message='limo_image_size_missing';
  end if;
  if attachment_size_bytes>0 or image_size_bytes>0 then
    select coalesce(p.is_premium,false)
       and (p.premium_expires_at is null or p.premium_expires_at>now_utc)
       and not coalesce(p.is_suspended,false)
      into is_premium_account
      from public.profiles p where p.id=new.sender_id;
    max_attachment_bytes:=case when is_premium_account then 41943040 else 1048576 end;
    max_image_bytes:=case when is_premium_account then 5242880 else 1048576 end;
    if attachment_size_bytes>max_attachment_bytes then
      raise exception using errcode='22023',message='limo_attachment_limit_exceeded';
    end if;
    if image_size_bytes>max_image_bytes then
      raise exception using errcode='22023',message='limo_image_limit_exceeded';
    end if;
  end if;
  if tg_table_name='global_messages' and tg_op='INSERT' then
    if coalesce(row_data->>'image_path','')<>'' or lower(coalesce(row_data->>'attachment_type','')) in ('video','image') then
      new:=jsonb_populate_record(new,jsonb_build_object('moderation_status','pending'));
    else
      new:=jsonb_populate_record(new,jsonb_build_object('moderation_status','approved'));
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists limo_guard_messages_content on public.messages;
create trigger limo_guard_messages_content
before insert or update of text,attachment_path,attachment_size,image_path,image_size
on public.messages for each row execute function public.limo_guard_message_content();
drop trigger if exists limo_guard_global_messages_content on public.global_messages;
create trigger limo_guard_global_messages_content
before insert or update of text,attachment_path,attachment_size,image_path,image_size
on public.global_messages for each row execute function public.limo_guard_message_content();
drop trigger if exists limo_guard_room_messages_content on public.limo_room_messages;
create trigger limo_guard_room_messages_content
before insert or update of text,attachment_path,attachment_size
on public.limo_room_messages for each row execute function public.limo_guard_message_content();

create or replace function public.limo_validate_message_report_selection()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare
  selected_count integer;
  distinct_count integer;
  matched_count integer;
begin
  if new.type<>'message' then return new; end if;
  selected_count:=coalesce(cardinality(new.message_ids),0);
  if selected_count<1 or selected_count>5 then
    raise exception using errcode='22023',message='limo_report_requires_1_to_5_messages';
  end if;
  if new.target_uid is null or new.target_uid=new.reporter_id then
    raise exception using errcode='22023',message='limo_report_target_invalid';
  end if;
  select count(distinct x) into distinct_count from unnest(new.message_ids) as x;
  if distinct_count<>selected_count then
    raise exception using errcode='22023',message='limo_report_duplicate_message';
  end if;
  if new.source_scope='global' then
    if new.chat_id is not null then raise exception using errcode='22023',message='limo_report_scope_invalid'; end if;
    select count(distinct m.id) into matched_count from public.global_messages m
     where m.id=any(new.message_ids) and m.sender_id=new.target_uid;
  else
    if new.chat_id is null then raise exception using errcode='22023',message='limo_report_chat_required'; end if;
    select count(distinct m.id) into matched_count from public.messages m
     where m.id=any(new.message_ids) and m.chat_id=new.chat_id and m.sender_id=new.target_uid;
  end if;
  if matched_count<>selected_count then
    raise exception using errcode='22023',message='limo_report_messages_do_not_match';
  end if;
  new.message_id:=new.message_ids[1];
  new.content:='';
  return new;
end;
$$;
drop trigger if exists limo_validate_message_report_selection on public.reports;
create trigger limo_validate_message_report_selection
before insert or update of type,message_ids,source_scope,chat_id,target_uid,reporter_id
on public.reports for each row execute function public.limo_validate_message_report_selection();

drop policy if exists global_messages_read on public.global_messages;
create policy global_messages_read on public.global_messages for select to authenticated
using ((expires_at is null or expires_at>now()) and
  (moderation_status='approved' or sender_id=auth.uid() or public.limo_is_admin()));

create table if not exists public.limo_media_moderation_audit(
 id uuid primary key default gen_random_uuid(),
 message_id uuid not null,
 actor_user_id uuid not null references auth.users(id) on delete cascade,
 action text not null check(action in ('approved','rejected')),
 note text not null default '',
 created_at timestamptz not null default now()
);
alter table public.limo_media_moderation_audit enable row level security;
revoke all on public.limo_media_moderation_audit from anon,authenticated;
grant select,insert on public.limo_media_moderation_audit to authenticated;
drop policy if exists limo_media_moderation_audit_admin_read on public.limo_media_moderation_audit;
create policy limo_media_moderation_audit_admin_read on public.limo_media_moderation_audit
for select to authenticated using(public.limo_is_admin());
drop policy if exists limo_media_moderation_audit_admin_insert on public.limo_media_moderation_audit;
create policy limo_media_moderation_audit_admin_insert on public.limo_media_moderation_audit
for insert to authenticated with check(actor_user_id=auth.uid() and public.limo_is_admin());

create index if not exists global_messages_moderation_status_created_idx
 on public.global_messages(moderation_status,created_at desc);
create unique index if not exists limo_official_channel_name_uidx
 on public.limo_public_rooms(lower(name))
 where room_kind='channel' and lower(name)='limo';

insert into public.limo_public_rooms(name,topic,category,language,room_kind,is_public,is_verified,is_archived,owner_id)
select 'Limo','کانال رسمی اطلاعیه‌ها و خبرهای لیمو چت','announcements','fa','channel',true,true,false,a.user_id
from public.limo_admins a
where not exists(select 1 from public.limo_public_rooms r where r.room_kind='channel' and lower(r.name)='limo')
order by a.created_at asc limit 1;

insert into public.limo_room_members(room_id,user_id,role)
select r.id,a.user_id,'owner'
from public.limo_public_rooms r
cross join lateral(select user_id from public.limo_admins order by created_at asc limit 1) a
where r.room_kind='channel' and lower(r.name)='limo'
on conflict(room_id,user_id) do nothing;
insert into public.limo_room_members(room_id,user_id,role)
select r.id,p.id,'member' from public.limo_public_rooms r cross join public.profiles p
where r.room_kind='channel' and lower(r.name)='limo'
on conflict(room_id,user_id) do nothing;

create or replace function public.limo_auto_join_official_channel()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into public.limo_room_members(room_id,user_id,role)
 select r.id,new.id,'member' from public.limo_public_rooms r
 where r.room_kind='channel' and lower(r.name)='limo' and r.is_public and not r.is_archived
 on conflict(room_id,user_id) do nothing;
 return new;
end;
$$;
drop trigger if exists limo_auto_join_official_channel on public.profiles;
create trigger limo_auto_join_official_channel after insert on public.profiles
for each row execute function public.limo_auto_join_official_channel();

update storage.buckets set file_size_limit=41943040,
 allowed_mime_types=array[
 'image/jpeg','image/png','image/webp','audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/aac',
 'video/mp4','video/webm','video/quicktime','application/pdf','application/zip',
 'application/x-zip-compressed','application/x-rar-compressed','application/vnd.rar'
 ]::text[] where id='chat-media';

drop policy if exists chat_media_audio_insert_authenticated on storage.objects;
drop policy if exists chat_media_insert_premium on storage.objects;
drop policy if exists limo_chat_media_upload_free on storage.objects;
drop policy if exists limo_chat_media_upload_premium on storage.objects;
create policy limo_chat_media_upload_free on storage.objects for insert to authenticated with check(
 bucket_id='chat-media' and owner_id=(auth.uid())::text
 and (storage.foldername(name))[2]=(auth.uid())::text
 and lower(storage.extension(name))=any(array['jpg','jpeg','png','webp','mp3','m4a','aac','ogg','webm','pdf','zip','rar','mp4','mov']::text[])
 and metadata->>'size' ~ '^[0-9]+$' and (metadata->>'size')::bigint between 1 and 1048576
 and exists(select 1 from public.profiles p where p.id=auth.uid() and not coalesce(p.is_premium,false) and not coalesce(p.is_suspended,false))
 and case when (storage.foldername(name))[1]='global' then true
  when (storage.foldername(name))[1]~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then public.limo_is_chat_member(((storage.foldername(name))[1])::uuid) or public.limo_is_room_member(((storage.foldername(name))[1])::uuid)
  else false end
);
create policy limo_chat_media_upload_premium on storage.objects for insert to authenticated with check(
 bucket_id='chat-media' and owner_id=(auth.uid())::text
 and (storage.foldername(name))[2]=(auth.uid())::text
 and lower(storage.extension(name))=any(array['jpg','jpeg','png','webp','mp3','m4a','aac','ogg','webm','pdf','zip','rar','mp4','mov']::text[])
 and metadata->>'size' ~ '^[0-9]+$' and (metadata->>'size')::bigint between 1 and 41943040
 and (public.limo_is_admin() or exists(
  select 1 from public.profiles p where p.id=auth.uid() and coalesce(p.is_premium,false)
   and (p.premium_expires_at is null or p.premium_expires_at>now()) and not coalesce(p.is_suspended,false)
 ))
 and case when (storage.foldername(name))[1]='global' then true
  when (storage.foldername(name))[1]~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then public.limo_is_chat_member(((storage.foldername(name))[1])::uuid) or public.limo_is_room_member(((storage.foldername(name))[1])::uuid)
  else false end
);

commit;
