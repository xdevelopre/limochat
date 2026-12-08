create or replace function public.limo_manage_chat_member(
  p_chat_id uuid,p_target_user_id uuid,p_action text,p_permissions jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare
  v_actor uuid:=auth.uid();
  v_actor_member public.chat_members%rowtype;
  v_target public.chat_members%rowtype;
  v_chat_type text;
  v_permissions jsonb:=coalesce(p_permissions,'{}'::jsonb);
  v_key text;
  v_allowed_keys text[]:=array['manage_members','promote_members','ban_users','invite_users','change_info','post_messages','delete_messages','pin_messages','manage_calls','manage_topics'];
begin
  if v_actor is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists(select 1 from public.profiles p where p.id=v_actor and not coalesce(p.is_suspended,false)) then raise exception 'ACCOUNT_UNAVAILABLE'; end if;
  if p_target_user_id is null or p_target_user_id=v_actor then raise exception 'INVALID_TARGET_MEMBER'; end if;
  if p_action not in ('promote','permissions','demote','remove') then raise exception 'INVALID_MEMBER_ACTION'; end if;
  if jsonb_typeof(v_permissions)<>'object' then raise exception 'INVALID_PERMISSIONS'; end if;
  for v_key in select jsonb_object_keys(v_permissions) loop
    if not (v_key=any(v_allowed_keys)) then raise exception 'UNKNOWN_ADMIN_RIGHT'; end if;
    if jsonb_typeof(v_permissions->v_key)<>'boolean' then raise exception 'ADMIN_RIGHT_MUST_BE_BOOLEAN'; end if;
  end loop;
  select chat_type into v_chat_type from public.chats where id=p_chat_id;
  if not found or v_chat_type not in ('group','channel') then raise exception 'COMMUNITY_NOT_FOUND'; end if;
  select * into v_actor_member from public.chat_members where chat_id=p_chat_id and user_id=v_actor for update;
  if not found or v_actor_member.role not in ('owner','admin') then raise exception 'CHAT_MANAGEMENT_REQUIRED'; end if;
  select * into v_target from public.chat_members where chat_id=p_chat_id and user_id=p_target_user_id for update;
  if not found then raise exception 'TARGET_MEMBER_NOT_FOUND'; end if;
  if v_actor_member.role='admin' then
    if not coalesce((v_actor_member.permissions->>'manage_members')::boolean,false) then raise exception 'MANAGE_MEMBERS_PERMISSION_REQUIRED'; end if;
    if v_target.role in ('owner','admin') then raise exception 'ONLY_OWNER_CAN_MANAGE_ADMINS'; end if;
  end if;
  if p_action='promote' then
    if v_actor_member.role='admin' and not coalesce((v_actor_member.permissions->>'promote_members')::boolean,false) then raise exception 'PROMOTE_MEMBERS_PERMISSION_REQUIRED'; end if;
    if v_target.role not in ('member','subscriber') then raise exception 'MEMBER_CANNOT_BE_PROMOTED'; end if;
    if v_actor_member.role='admin' then
      for v_key in select jsonb_object_keys(v_permissions) loop
        if coalesce((v_permissions->>v_key)::boolean,false) and not coalesce((v_actor_member.permissions->>v_key)::boolean,false) then raise exception 'CANNOT_DELEGATE_UNOWNED_RIGHT'; end if;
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
    update public.chat_members set role=case when v_chat_type='channel' then 'subscriber' else 'member' end,permissions='{}'::jsonb where chat_id=p_chat_id and user_id=p_target_user_id;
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
revoke all on function public.limo_manage_chat_member(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.limo_manage_chat_member(uuid,uuid,text,jsonb) to authenticated;

create or replace function public.can_send_to_chat(target_chat uuid,sender uuid default auth.uid())
returns boolean language sql stable security definer set search_path=''
as $function$
select auth.uid() is not null
 and sender is not distinct from auth.uid()
 and exists(select 1 from public.profiles p where p.id=auth.uid() and not coalesce(p.is_suspended,false))
 and public.is_chat_member(target_chat,auth.uid())
 and exists(select 1 from public.chats c where c.id=target_chat and
   (c.chat_type<>'channel' or exists(select 1 from public.chat_members actor
      where actor.chat_id=target_chat and actor.user_id=auth.uid()
      and (actor.role='owner' or (actor.role='admin' and coalesce((actor.permissions->>'post_messages')::boolean,false))))))
 and not exists(select 1 from public.chat_members recipient where recipient.chat_id=target_chat
      and recipient.user_id<>auth.uid() and public.limo_is_blocked_pair(auth.uid(),recipient.user_id));
$function$;
revoke all on function public.can_send_to_chat(uuid,uuid) from public,anon;
grant execute on function public.can_send_to_chat(uuid,uuid) to authenticated;