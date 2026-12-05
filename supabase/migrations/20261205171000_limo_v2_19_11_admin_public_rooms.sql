begin;

alter table public.limo_admin_chat_access_logs
  drop constraint if exists limo_admin_chat_access_logs_action_check;
alter table public.limo_admin_chat_access_logs
  add constraint limo_admin_chat_access_logs_action_check
  check (action in (
    'list_user_chats',
    'read_private_messages',
    'read_global_messages',
    'read_secure_chat_metadata',
    'list_user_rooms',
    'read_room_messages'
  ));

CREATE OR REPLACE FUNCTION public.limo_admin_get_room_messages(p_user_id uuid, p_room_id uuid, p_reason text, p_before_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_before_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, chat_id uuid, chat_type text, sender_id uuid, sender_name text, sender_username text, text text, image_name text, image_size bigint, reply_to jsonb, reactions jsonb, status text, edited boolean, edited_at timestamp with time zone, attachment_type text, attachment_name text, attachment_size bigint, created_at timestamp with time zone, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_admin uuid := auth.uid();
  v_reason text := btrim(coalesce(p_reason,''));
  v_rows integer := 0;
  v_limit integer := least(greatest(coalesce(p_limit,50),1),100);
begin
  if v_admin is null or not exists (select 1 from public.limo_admins a where a.user_id=v_admin) then
    raise exception 'ADMIN_ONLY' using errcode='42501';
  end if;
  if p_user_id is null or p_room_id is null then raise exception 'TARGET_AND_ROOM_REQUIRED' using errcode='22023'; end if;
  if char_length(v_reason)<8 or char_length(v_reason)>500 then
    raise exception 'ACCESS_REASON_REQUIRED_8_TO_500_CHARS' using errcode='22023';
  end if;
  if (p_before_created_at is null) <> (p_before_id is null) then
    raise exception 'INVALID_MESSAGE_CURSOR' using errcode='22023';
  end if;
  if not exists (
    select 1 from public.limo_room_members rm
    where rm.room_id=p_room_id and rm.user_id=p_user_id
  ) then
    raise exception 'TARGET_USER_IS_NOT_ROOM_MEMBER' using errcode='42501';
  end if;

  return query
  select m.id,m.room_id,r.room_kind,m.sender_id,m.sender_name,p.username,m.text,
         null::text,null::bigint,m.reply_to,m.reactions,null::text,m.edited,m.edited_at,
         m.attachment_type,m.attachment_name,m.attachment_size,m.created_at,m.expires_at
  from public.limo_room_messages m
  join public.limo_public_rooms r on r.id=m.room_id
  left join public.profiles p on p.id=m.sender_id
  where m.room_id=p_room_id
    and (m.expires_at is null or m.expires_at>now())
    and (p_before_created_at is null or (m.created_at,m.id)<(p_before_created_at,p_before_id))
  order by m.created_at desc,m.id desc
  limit v_limit+1;

  get diagnostics v_rows = row_count;
  insert into public.limo_admin_chat_access_logs
    (admin_user_id,target_user_id,chat_id,action,reason,rows_returned,details)
  values
    (v_admin,p_user_id,p_room_id,'read_room_messages',v_reason,least(v_rows,v_limit),
     jsonb_build_object('returned_with_sentinel',v_rows,'page_limit',v_limit));
end;
$function$


CREATE OR REPLACE FUNCTION public.limo_admin_get_user_rooms(p_user_id uuid, p_reason text)
 RETURNS TABLE(room_id uuid, room_name text, topic text, category text, language text, room_kind text, is_public boolean, is_verified boolean, room_created_at timestamp with time zone, room_updated_at timestamp with time zone, member_role text, joined_at timestamp with time zone, member_count bigint, message_count bigint, last_message_at timestamp with time zone, owner_username text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_admin uuid := auth.uid();
  v_reason text := btrim(coalesce(p_reason,''));
  v_rows integer := 0;
begin
  if v_admin is null or not exists (select 1 from public.limo_admins a where a.user_id=v_admin) then
    raise exception 'ADMIN_ONLY' using errcode='42501';
  end if;
  if p_user_id is null then raise exception 'TARGET_USER_REQUIRED' using errcode='22023'; end if;
  if char_length(v_reason)<8 or char_length(v_reason)>500 then
    raise exception 'ACCESS_REASON_REQUIRED_8_TO_500_CHARS' using errcode='22023';
  end if;

  return query
  select r.id,r.name,r.topic,r.category,r.language,r.room_kind,r.is_public,r.is_verified,
         r.created_at,r.updated_at,rm.role,rm.joined_at,
         coalesce(members.member_count,0)::bigint,coalesce(stats.message_count,0)::bigint,
         stats.last_message_at,owner_profile.username
  from public.limo_room_members rm
  join public.limo_public_rooms r on r.id=rm.room_id
  left join public.profiles owner_profile on owner_profile.id=r.owner_id
  left join lateral (
    select count(*)::bigint member_count
    from public.limo_room_members all_members where all_members.room_id=r.id
  ) members on true
  left join lateral (
    select count(*)::bigint message_count,max(m.created_at) last_message_at
    from public.limo_room_messages m
    where m.room_id=r.id and (m.expires_at is null or m.expires_at>now())
  ) stats on true
  where rm.user_id=p_user_id
  order by r.updated_at desc,r.id
  limit 200;

  get diagnostics v_rows = row_count;
  insert into public.limo_admin_chat_access_logs
    (admin_user_id,target_user_id,action,reason,rows_returned,details)
  values
    (v_admin,p_user_id,'list_user_rooms',v_reason,v_rows,jsonb_build_object('result_limit',200));
end;
$function$


revoke all on function public.limo_admin_get_user_rooms(uuid,text) from public,anon;
grant execute on function public.limo_admin_get_user_rooms(uuid,text) to authenticated;
revoke all on function public.limo_admin_get_room_messages(uuid,uuid,text,timestamptz,uuid,integer) from public,anon;
grant execute on function public.limo_admin_get_room_messages(uuid,uuid,text,timestamptz,uuid,integer) to authenticated;

insert into public.limo_schema_migrations(version,notes)
values ('2.19.11.1','Extend audited Admin Chats inspection to public rooms and their messages.')
on conflict(version) do update set notes=excluded.notes;

commit;
