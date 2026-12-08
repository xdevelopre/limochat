alter table public.chat_members
  add column if not exists permissions jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='chat_members_permissions_object_check' and conrelid='public.chat_members'::regclass) then
    alter table public.chat_members add constraint chat_members_permissions_object_check check (jsonb_typeof(permissions)='object') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname='chat_members_role_check' and conrelid='public.chat_members'::regclass) then
    alter table public.chat_members add constraint chat_members_role_check check (role in ('owner','admin','member','subscriber')) not valid;
  end if;
end $$;

alter table public.chat_members validate constraint chat_members_permissions_object_check;
alter table public.chat_members validate constraint chat_members_role_check;
create index if not exists chat_members_chat_role_idx on public.chat_members(chat_id, role);

create or replace function public.limo_manage_chat_member(
  p_chat_id uuid,
  p_target_user_id uuid,
  p_action text,
  p_permissions jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_actor_member public.chat_members%rowtype;
  v_target public.chat_members%rowtype;
  v_chat_type text;
  v_permissions jsonb := coalesce(p_permissions, '{}'::jsonb);
  v_key text;
  v_allowed_keys text[] := array[
    'manage_members','promote_members','ban_users','invite_users',
    'change_info','delete_messages','pin_messages','manage_calls','manage_topics'
  ];
begin
  if v_actor is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists (select 1 from public.profiles p where p.id=v_actor and not coalesce(p.is_suspended,false)) then
    raise exception 'ACCOUNT_UNAVAILABLE';
  end if;
  if p_target_user_id is null or p_target_user_id=v_actor then raise exception 'INVALID_TARGET_MEMBER'; end if;
  if p_action not in ('promote','permissions','demote','remove') then raise exception 'INVALID_MEMBER_ACTION'; end if;
  if jsonb_typeof(v_permissions)<>'object' then raise exception 'INVALID_PERMISSIONS'; end if;

  for v_key in select jsonb_object_keys(v_permissions)
  loop
    if not (v_key = any(v_allowed_keys)) then raise exception 'UNKNOWN_ADMIN_RIGHT'; end if;
    if jsonb_typeof(v_permissions->v_key)<>'boolean' then raise exception 'ADMIN_RIGHT_MUST_BE_BOOLEAN'; end if;
  end loop;

  select chat_type into v_chat_type from public.chats where id=p_chat_id;
  if not found or v_chat_type not in ('group','channel') then raise exception 'COMMUNITY_NOT_FOUND'; end if;

  select * into v_actor_member from public.chat_members
  where chat_id=p_chat_id and user_id=v_actor for update;
  if not found or v_actor_member.role not in ('owner','admin') then raise exception 'CHAT_MANAGEMENT_REQUIRED'; end if;

  select * into v_target from public.chat_members
  where chat_id=p_chat_id and user_id=p_target_user_id for update;
  if not found then raise exception 'TARGET_MEMBER_NOT_FOUND'; end if;

  if v_actor_member.role='admin' then
    if not coalesce((v_actor_member.permissions->>'manage_members')::boolean,false) then raise exception 'MANAGE_MEMBERS_PERMISSION_REQUIRED'; end if;
    if v_target.role in ('owner','admin') then raise exception 'ONLY_OWNER_CAN_MANAGE_ADMINS'; end if;
  end if;

  if p_action='promote' then
    if v_actor_member.role='admin' and not coalesce((v_actor_member.permissions->>'promote_members')::boolean,false) then raise exception 'PROMOTE_MEMBERS_PERMISSION_REQUIRED'; end if;
    if v_target.role not in ('member','subscriber') then raise exception 'MEMBER_CANNOT_BE_PROMOTED'; end if;
    if v_actor_member.role='admin' then
      for v_key in select jsonb_object_keys(v_permissions)
      loop
        if coalesce((v_permissions->>v_key)::boolean,false) and not coalesce((v_actor_member.permissions->>v_key)::boolean,false) then
          raise exception 'CANNOT_DELEGATE_UNOWNED_RIGHT';
        end if;
      end loop;
    end if;
    update public.chat_members set role='admin',permissions=v_permissions where chat_id=p_chat_id and user_id=p_target_user_id;
    return jsonb_build_object('ok',true,'action','promote','role','admin','permissions',v_permissions);

  elsif p_action='permissions' then
    if v_actor_member.role<>'owner' then raise exception 'ONLY_OWNER_CAN_EDIT_ADMIN_RIGHTS'; end if;
    if v_target.role<>'admin' then raise exception 'TARGET_IS_NOT_ADMIN'; end if;
    update public.chat_members set permissions=v_permissions where chat_id=p_chat_id and user_id=p_target_user_id;
    return jsonb_build_object('ok',true,'action','permissions','permissions',v_permissions);

  elsif p_action='demote' then
    if v_actor_member.role<>'owner' then raise exception 'ONLY_OWNER_CAN_DEMOTE_ADMINS'; end if;
    if v_target.role<>'admin' then raise exception 'TARGET_IS_NOT_ADMIN'; end if;
    update public.chat_members set role=case when v_chat_type='channel' then 'subscriber' else 'member' end,permissions='{}'::jsonb
    where chat_id=p_chat_id and user_id=p_target_user_id;
    return jsonb_build_object('ok',true,'action','demote','role',case when v_chat_type='channel' then 'subscriber' else 'member' end);

  elsif p_action='remove' then
    if v_target.role='owner' then raise exception 'OWNER_CANNOT_BE_REMOVED'; end if;
    if v_actor_member.role='admin' and not coalesce((v_actor_member.permissions->>'ban_users')::boolean,false) then raise exception 'BAN_USERS_PERMISSION_REQUIRED'; end if;
    delete from public.chat_members where chat_id=p_chat_id and user_id=p_target_user_id;
    return jsonb_build_object('ok',true,'action','remove');
  end if;
  raise exception 'INVALID_MEMBER_ACTION';
end;
$$;

revoke all on function public.limo_manage_chat_member(uuid,uuid,text,jsonb) from public, anon;
grant execute on function public.limo_manage_chat_member(uuid,uuid,text,jsonb) to authenticated;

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
  v_actor uuid := auth.uid();
  v_chat_type text;
  v_actor_role text;
  v_actor_permissions jsonb;
  v_name text;
  v_description text;
begin
  if v_actor is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists (select 1 from public.profiles p where p.id=v_actor and not coalesce(p.is_suspended,false)) then
    raise exception 'ACCOUNT_UNAVAILABLE';
  end if;
  select role,permissions into v_actor_role,v_actor_permissions from public.chat_members
  where chat_id=p_chat_id and user_id=v_actor;
  if not found or (v_actor_role<>'owner' and not (v_actor_role='admin' and coalesce((v_actor_permissions->>'change_info')::boolean,false))) then
    raise exception 'CHAT_INFO_PERMISSION_REQUIRED';
  end if;
  select chat_type into v_chat_type from public.chats where id=p_chat_id;
  if not found or v_chat_type not in ('group','channel') then raise exception 'COMMUNITY_NOT_FOUND'; end if;
  if p_name is not null then
    v_name:=trim(p_name);
    if char_length(v_name)<2 or char_length(v_name)>70 then raise exception 'INVALID_NAME'; end if;
  end if;
  if p_description is not null then
    v_description:=trim(p_description);
    if char_length(v_description)>500 then raise exception 'DESCRIPTION_TOO_LONG'; end if;
  end if;
  if p_auto_delete_seconds is not null and p_auto_delete_seconds not in (0,86400,604800,2592000) then raise exception 'INVALID_AUTO_DELETE'; end if;
  if p_avatar_path is not null then
    if p_avatar_path not like p_chat_id::text || '/%' or not exists(
      select 1 from storage.objects o where o.bucket_id='chat-media' and o.name=p_avatar_path and o.owner_id=v_actor::text
    ) then raise exception 'INVALID_AVATAR_PATH'; end if;
  end if;
  update public.chats set name=coalesce(v_name,name),description=coalesce(v_description,description),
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

drop policy if exists members_insert_managers_only on public.chat_members;
create policy members_insert_managers_only on public.chat_members
for insert to authenticated
with check (
  role in ('member','subscriber')
  and (
    public.limo_is_admin()
    or exists (
      select 1 from public.chat_members actor
      where actor.chat_id=chat_members.chat_id and actor.user_id=(select auth.uid())
        and (actor.role='owner' or (actor.role='admin' and coalesce((actor.permissions->>'invite_users')::boolean,false)))
    )
  )
);

drop policy if exists members_delete on public.chat_members;
create policy members_delete on public.chat_members
for delete to authenticated
using (
  (user_id=(select auth.uid()) and role<>'owner')
  or public.limo_is_admin()
  or exists (
    select 1 from public.chat_members actor
    where actor.chat_id=chat_members.chat_id and actor.user_id=(select auth.uid())
      and (
        actor.role='owner'
        or (actor.role='admin' and role not in ('owner','admin')
            and coalesce((actor.permissions->>'manage_members')::boolean,false)
            and coalesce((actor.permissions->>'ban_users')::boolean,false))
      )
  )
);
