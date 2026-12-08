alter table public.chats
  add column if not exists description text not null default '',
  add column if not exists avatar_path text,
  add column if not exists auto_delete_seconds integer not null default 0,
  add column if not exists is_public boolean not null default false,
  add column if not exists invite_code text;

update public.chats
set invite_code = substr(replace(gen_random_uuid()::text, '-', ''), 1, 20)
where invite_code is null or invite_code = '';

alter table public.chats
  alter column invite_code set default substr(replace(gen_random_uuid()::text, '-', ''), 1, 20),
  alter column invite_code set not null;

create unique index if not exists chats_invite_code_uidx on public.chats(invite_code);
create index if not exists chats_type_public_updated_idx on public.chats(chat_type, is_public, updated_at desc);

do $$
begin
  if not exists (select 1 from pg_constraint where conname='chats_auto_delete_seconds_check' and conrelid='public.chats'::regclass) then
    alter table public.chats add constraint chats_auto_delete_seconds_check
      check (auto_delete_seconds in (0, 86400, 604800, 2592000));
  end if;
  if not exists (select 1 from pg_constraint where conname='chats_description_length_check' and conrelid='public.chats'::regclass) then
    alter table public.chats add constraint chats_description_length_check
      check (char_length(description) <= 500);
  end if;
end $$;

create or replace function public.limo_create_community(
  p_name text,
  p_member_ids uuid[] default '{}'::uuid[],
  p_is_channel boolean default false,
  p_description text default '',
  p_auto_delete_seconds integer default 0,
  p_is_public boolean default false
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_chat uuid;
  v_member uuid;
  v_name text := trim(coalesce(p_name, ''));
  v_description text := trim(coalesce(p_description, ''));
begin
  if v_user is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists (select 1 from public.profiles p where p.id=v_user and not coalesce(p.is_suspended,false)) then
    raise exception 'ACCOUNT_UNAVAILABLE';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 70 then raise exception 'INVALID_NAME'; end if;
  if char_length(v_description) > 500 then raise exception 'DESCRIPTION_TOO_LONG'; end if;
  if coalesce(p_auto_delete_seconds,0) not in (0,86400,604800,2592000) then raise exception 'INVALID_AUTO_DELETE'; end if;
  if coalesce(cardinality(p_member_ids),0) > 500 then raise exception 'TOO_MANY_MEMBERS'; end if;

  insert into public.chats(name, chat_type, created_by, description, auto_delete_seconds, is_public)
  values(v_name, case when coalesce(p_is_channel,false) then 'channel' else 'group' end,
         v_user, v_description, coalesce(p_auto_delete_seconds,0), coalesce(p_is_public,false))
  returning id into v_chat;

  insert into public.chat_members(chat_id,user_id,role) values(v_chat,v_user,'owner');

  for v_member in
    select distinct x from unnest(coalesce(p_member_ids,'{}'::uuid[])) as x where x is not null
  loop
    if v_member <> v_user then
      if not exists(select 1 from public.profiles p where p.id=v_member and not coalesce(p.is_suspended,false)) then
        raise exception 'INVALID_MEMBER';
      end if;
      if public.limo_is_blocked_pair(v_user,v_member) then raise exception 'BLOCKED_MEMBER'; end if;
      insert into public.chat_members(chat_id,user_id,role)
      values(v_chat,v_member,case when coalesce(p_is_channel,false) then 'subscriber' else 'member' end)
      on conflict do nothing;
    end if;
  end loop;

  return v_chat;
end;
$$;

revoke all on function public.limo_create_community(text,uuid[],boolean,text,integer,boolean) from public, anon;
grant execute on function public.limo_create_community(text,uuid[],boolean,text,integer,boolean) to authenticated;

create or replace function public.limo_update_chat_details(
  p_chat_id uuid,
  p_name text default null,
  p_description text default null,
  p_auto_delete_seconds integer default null,
  p_is_public boolean default null,
  p_avatar_path text default null,
  p_clear_avatar boolean default false
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chat_type text;
  v_name text;
  v_description text;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not public.limo_can_manage_chat(p_chat_id) then raise exception 'CHAT_MANAGEMENT_REQUIRED'; end if;
  select chat_type into v_chat_type from public.chats where id=p_chat_id;
  if not found or v_chat_type not in ('group','channel') then raise exception 'COMMUNITY_NOT_FOUND'; end if;

  if p_name is not null then
    v_name := trim(p_name);
    if char_length(v_name)<2 or char_length(v_name)>70 then raise exception 'INVALID_NAME'; end if;
  end if;
  if p_description is not null then
    v_description := trim(p_description);
    if char_length(v_description)>500 then raise exception 'DESCRIPTION_TOO_LONG'; end if;
  end if;
  if p_auto_delete_seconds is not null and p_auto_delete_seconds not in (0,86400,604800,2592000) then
    raise exception 'INVALID_AUTO_DELETE';
  end if;
  if p_avatar_path is not null then
    if p_avatar_path not like p_chat_id::text || '/%' or not exists(
      select 1 from storage.objects o
      where o.bucket_id='chat-media' and o.name=p_avatar_path
        and o.owner_id=auth.uid()::text
    ) then raise exception 'INVALID_AVATAR_PATH'; end if;
  end if;

  update public.chats
  set name=coalesce(v_name,name),
      description=coalesce(v_description,description),
      auto_delete_seconds=coalesce(p_auto_delete_seconds,auto_delete_seconds),
      is_public=coalesce(p_is_public,is_public),
      avatar_path=case when coalesce(p_clear_avatar,false) then null else coalesce(p_avatar_path,avatar_path) end,
      updated_at=now()
  where id=p_chat_id;
  return true;
end;
$$;

revoke all on function public.limo_update_chat_details(uuid,text,text,integer,boolean,text,boolean) from public, anon;
grant execute on function public.limo_update_chat_details(uuid,text,text,integer,boolean,text,boolean) to authenticated;

create or replace function public.limo_join_chat_by_invite(p_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_chat public.chats%rowtype;
begin
  if v_user is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists (select 1 from public.profiles p where p.id=v_user and not coalesce(p.is_suspended,false)) then
    raise exception 'ACCOUNT_UNAVAILABLE';
  end if;
  select * into v_chat from public.chats
  where invite_code=trim(coalesce(p_invite_code,'')) for update;
  if not found then raise exception 'INVITE_NOT_FOUND'; end if;

  if exists(
    select 1 from public.chat_members cm
    where cm.chat_id=v_chat.id and public.limo_is_blocked_pair(v_user,cm.user_id)
  ) then raise exception 'INVITE_BLOCKED'; end if;

  insert into public.chat_members(chat_id,user_id,role)
  values(v_chat.id,v_user,case when v_chat.chat_type='channel' then 'subscriber' else 'member' end)
  on conflict do nothing;
  return v_chat.id;
end;
$$;

revoke all on function public.limo_join_chat_by_invite(text) from public, anon;
grant execute on function public.limo_join_chat_by_invite(text) to authenticated;

create or replace function public.limo_apply_chat_auto_delete()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_seconds integer;
  v_deadline timestamptz;
begin
  select auto_delete_seconds into v_seconds
  from public.chats
  where id=new.chat_id and chat_type='group';

  if coalesce(v_seconds,0)>0 then
    v_deadline := now() + make_interval(secs => v_seconds);
    if new.expires_at is null then
      new.expires_at := v_deadline;
    else
      new.expires_at := least(new.expires_at,v_deadline);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists limo_messages_group_auto_delete on public.messages;
create trigger limo_messages_group_auto_delete
before insert on public.messages
for each row execute function public.limo_apply_chat_auto_delete();