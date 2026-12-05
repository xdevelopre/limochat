-- Store public-room identifiers in JSON details, not the chats FK column.
begin;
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
    (admin_user_id,target_user_id,action,reason,rows_returned,details)
  values
    (v_admin,p_user_id,'read_room_messages',v_reason,least(v_rows,v_limit),
     jsonb_build_object('room_id',p_room_id,'returned_with_sentinel',v_rows,'page_limit',v_limit));
end;
$function$
;
insert into public.limo_schema_migrations(version,notes) values ('2.19.11.2','Fix audit correlation for public room message reads by storing room_id in details, separate from chats foreign key.') on conflict(version) do update set notes=excluded.notes;
commit;
