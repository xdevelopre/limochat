begin;

create table if not exists public.limo_admin_chat_access_logs (
  id bigint generated always as identity primary key,
  admin_user_id uuid references auth.users(id) on delete set null,
  target_user_id uuid references public.profiles(id) on delete set null,
  chat_id uuid references public.chats(id) on delete set null,
  action text not null check (action in ('list_user_chats','read_private_messages','read_global_messages','read_secure_chat_metadata')),
  reason text not null check (char_length(reason) between 8 and 500),
  rows_returned integer not null default 0 check (rows_returned >= 0),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists limo_admin_chat_access_logs_created_idx
  on public.limo_admin_chat_access_logs(created_at desc);
create index if not exists limo_admin_chat_access_logs_target_idx
  on public.limo_admin_chat_access_logs(target_user_id, created_at desc);

alter table public.limo_admin_chat_access_logs enable row level security;
revoke all privileges on table public.limo_admin_chat_access_logs from public, anon, authenticated;
grant select on table public.limo_admin_chat_access_logs to authenticated;
drop policy if exists limo_admin_chat_access_logs_admin_read on public.limo_admin_chat_access_logs;
create policy limo_admin_chat_access_logs_admin_read
on public.limo_admin_chat_access_logs for select to authenticated
using ((select public.limo_is_admin()));

CREATE OR REPLACE FUNCTION public.limo_admin_get_chat_access_logs(p_limit integer DEFAULT 50)
 RETURNS TABLE(id bigint, admin_user_id uuid, target_user_id uuid, chat_id uuid, action text, reason text, rows_returned integer, details jsonb, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_admin uuid := auth.uid();
begin
  if v_admin is null or not exists (select 1 from public.limo_admins a where a.user_id=v_admin) then
    raise exception 'ADMIN_ONLY' using errcode='42501';
  end if;
  return query
  select l.id,l.admin_user_id,l.target_user_id,l.chat_id,l.action,l.reason,l.rows_returned,l.details,l.created_at
  from public.limo_admin_chat_access_logs l
  order by l.created_at desc,l.id desc
  limit least(greatest(coalesce(p_limit,50),1),100);
end;
$function$


CREATE OR REPLACE FUNCTION public.limo_admin_get_chat_messages(p_user_id uuid, p_chat_id uuid, p_reason text, p_before_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_before_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 50)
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
  if p_user_id is null or p_chat_id is null then raise exception 'TARGET_AND_CHAT_REQUIRED' using errcode='22023'; end if;
  if char_length(v_reason)<8 or char_length(v_reason)>500 then
    raise exception 'ACCESS_REASON_REQUIRED_8_TO_500_CHARS' using errcode='22023';
  end if;
  if (p_before_created_at is null) <> (p_before_id is null) then
    raise exception 'INVALID_MESSAGE_CURSOR' using errcode='22023';
  end if;
  if not exists (select 1 from public.chat_members cm where cm.chat_id=p_chat_id and cm.user_id=p_user_id) then
    raise exception 'TARGET_USER_IS_NOT_CHAT_MEMBER' using errcode='42501';
  end if;

  return query
  select m.id, m.chat_id, c.chat_type, m.sender_id, m.sender_name, p.username,
         m.text, m.image_name, m.image_size, m.reply_to, m.reactions, m.status,
         m.edited, m.edited_at, m.attachment_type, m.attachment_name,
         m.attachment_size, m.created_at, m.expires_at
  from public.messages m
  join public.chats c on c.id=m.chat_id
  left join public.profiles p on p.id=m.sender_id
  where m.chat_id=p_chat_id
    and (m.expires_at is null or m.expires_at>now())
    and (p_before_created_at is null or (m.created_at,m.id)<(p_before_created_at,p_before_id))
  order by m.created_at desc, m.id desc
  limit v_limit+1;

  get diagnostics v_rows = row_count;
  insert into public.limo_admin_chat_access_logs
    (admin_user_id,target_user_id,chat_id,action,reason,rows_returned,details)
  values
    (v_admin,p_user_id,p_chat_id,'read_private_messages',v_reason,least(v_rows,v_limit),
     jsonb_build_object('returned_with_sentinel',v_rows,'page_limit',v_limit));
end;
$function$


CREATE OR REPLACE FUNCTION public.limo_admin_get_secure_chat_summary(p_user_id uuid, p_reason text)
 RETURNS TABLE(peer_user_id uuid, peer_username text, peer_display_name text, message_count bigint, first_message_at timestamp with time zone, last_message_at timestamp with time zone, format_versions smallint[])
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
  select peers.peer_id,p.username,coalesce(nullif(p.display_name,''),p.username,'کاربر'),
         count(*)::bigint,min(s.created_at),max(s.created_at),
         array_agg(distinct s.format_version order by s.format_version)
  from public.limo_secure_messages s
  cross join lateral (
    select case when s.sender_id=p_user_id then s.recipient_id else s.sender_id end as peer_id
  ) peers
  left join public.profiles p on p.id=peers.peer_id
  where s.sender_id=p_user_id or s.recipient_id=p_user_id
  group by peers.peer_id,p.username,p.display_name
  order by max(s.created_at) desc;

  get diagnostics v_rows = row_count;
  insert into public.limo_admin_chat_access_logs
    (admin_user_id,target_user_id,action,reason,rows_returned,details)
  values
    (v_admin,p_user_id,'read_secure_chat_metadata',v_reason,v_rows,
     jsonb_build_object('content_returned',false,'ciphertext_selected',false));
end;
$function$


CREATE OR REPLACE FUNCTION public.limo_admin_get_user_chats(p_user_id uuid, p_reason text)
 RETURNS TABLE(chat_id uuid, chat_type text, chat_name text, chat_created_at timestamp with time zone, chat_updated_at timestamp with time zone, last_message text, message_count bigint, last_message_at timestamp with time zone, member_count bigint, participants jsonb)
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
  if not exists (select 1 from public.profiles p where p.id=p_user_id) then
    raise exception 'TARGET_USER_NOT_FOUND' using errcode='P0002';
  end if;

  return query
  select c.id, c.chat_type, c.name, c.created_at, c.updated_at, c.last_message,
         coalesce(stats.message_count,0)::bigint, stats.last_message_at,
         coalesce(members.member_count,0)::bigint, coalesce(members.participants,'[]'::jsonb)
  from public.chats c
  join public.chat_members target_member on target_member.chat_id=c.id and target_member.user_id=p_user_id
  left join lateral (
    select count(*)::bigint as message_count, max(m.created_at) as last_message_at
    from public.messages m
    where m.chat_id=c.id and (m.expires_at is null or m.expires_at>now())
  ) stats on true
  left join lateral (
    select count(*)::bigint as member_count,
           jsonb_agg(jsonb_build_object(
             'user_id', cm.user_id,
             'username', p.username,
             'display_name', coalesce(nullif(p.display_name,''),p.username,'کاربر'),
             'role', cm.role
           ) order by cm.created_at, cm.user_id) as participants
    from public.chat_members cm
    left join public.profiles p on p.id=cm.user_id
    where cm.chat_id=c.id
  ) members on true
  order by c.updated_at desc, c.id
  limit 200;

  get diagnostics v_rows = row_count;
  insert into public.limo_admin_chat_access_logs
    (admin_user_id,target_user_id,action,reason,rows_returned,details)
  values
    (v_admin,p_user_id,'list_user_chats',v_reason,v_rows,jsonb_build_object('result_limit',200));
end;
$function$


CREATE OR REPLACE FUNCTION public.limo_admin_get_user_global_messages(p_user_id uuid, p_reason text, p_before_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_before_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, sender_id uuid, sender_name text, sender_username text, text text, image_name text, image_size bigint, reply_to jsonb, reactions jsonb, status text, edited boolean, edited_at timestamp with time zone, attachment_type text, attachment_name text, attachment_size bigint, created_at timestamp with time zone, expires_at timestamp with time zone)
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
  if p_user_id is null then raise exception 'TARGET_USER_REQUIRED' using errcode='22023'; end if;
  if char_length(v_reason)<8 or char_length(v_reason)>500 then
    raise exception 'ACCESS_REASON_REQUIRED_8_TO_500_CHARS' using errcode='22023';
  end if;
  if (p_before_created_at is null) <> (p_before_id is null) then
    raise exception 'INVALID_MESSAGE_CURSOR' using errcode='22023';
  end if;

  return query
  select m.id,m.sender_id,m.sender_name,p.username,m.text,m.image_name,m.image_size,
         m.reply_to,m.reactions,m.status,m.edited,m.edited_at,m.attachment_type,
         m.attachment_name,m.attachment_size,m.created_at,m.expires_at
  from public.global_messages m
  left join public.profiles p on p.id=m.sender_id
  where m.sender_id=p_user_id
    and (m.expires_at is null or m.expires_at>now())
    and (p_before_created_at is null or (m.created_at,m.id)<(p_before_created_at,p_before_id))
  order by m.created_at desc,m.id desc
  limit v_limit+1;

  get diagnostics v_rows = row_count;
  insert into public.limo_admin_chat_access_logs
    (admin_user_id,target_user_id,action,reason,rows_returned,details)
  values
    (v_admin,p_user_id,'read_global_messages',v_reason,least(v_rows,v_limit),
     jsonb_build_object('returned_with_sentinel',v_rows,'page_limit',v_limit));
end;
$function$


CREATE OR REPLACE FUNCTION public.limo_admin_search_chat_users(p_query text, p_limit integer DEFAULT 20)
 RETURNS TABLE(user_id uuid, username text, display_name text, bio text, avatar_url text, public_id text, created_at timestamp with time zone, is_premium boolean, premium_expires_at timestamp with time zone, is_suspended boolean, suspended_until timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_admin uuid := auth.uid();
  v_query text := btrim(coalesce(p_query, ''));
begin
  if v_admin is null or not exists (select 1 from public.limo_admins a where a.user_id = v_admin) then
    raise exception 'ADMIN_ONLY' using errcode = '42501';
  end if;
  if char_length(v_query) < 2 or char_length(v_query) > 80 then
    raise exception 'SEARCH_TERM_MUST_BE_2_TO_80_CHARS' using errcode = '22023';
  end if;

  return query
  select p.id, p.username, p.display_name, p.bio, p.avatar_url, p.public_id,
         p.created_at, coalesce(p.is_premium,false), p.premium_expires_at,
         coalesce(p.is_suspended,false), p.suspended_until
  from public.profiles p
  where position(lower(v_query) in lower(concat_ws(' ', p.username, p.display_name, p.public_id, p.id::text))) > 0
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit,20),1),30);
end;
$function$


revoke all on function public.limo_admin_search_chat_users(text,integer) from public,anon;
grant execute on function public.limo_admin_search_chat_users(text,integer) to authenticated;
revoke all on function public.limo_admin_get_user_chats(uuid,text) from public,anon;
grant execute on function public.limo_admin_get_user_chats(uuid,text) to authenticated;
revoke all on function public.limo_admin_get_chat_messages(uuid,uuid,text,timestamptz,uuid,integer) from public,anon;
grant execute on function public.limo_admin_get_chat_messages(uuid,uuid,text,timestamptz,uuid,integer) to authenticated;
revoke all on function public.limo_admin_get_user_global_messages(uuid,text,timestamptz,uuid,integer) from public,anon;
grant execute on function public.limo_admin_get_user_global_messages(uuid,text,timestamptz,uuid,integer) to authenticated;
revoke all on function public.limo_admin_get_secure_chat_summary(uuid,text) from public,anon;
grant execute on function public.limo_admin_get_secure_chat_summary(uuid,text) to authenticated;
revoke all on function public.limo_admin_get_chat_access_logs(integer) from public,anon;
grant execute on function public.limo_admin_get_chat_access_logs(integer) to authenticated;

insert into public.limo_schema_migrations(version,notes)
values ('2.19.11','Admin Chats section: audited admin-only user/chat/message inspection, global posts, encrypted-chat metadata-only summary and access history.')
on conflict(version) do update set notes=excluded.notes;

commit;
