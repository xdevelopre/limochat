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
  if not exists (
    select 1 from public.profiles p
    where p.id=v_user and not coalesce(p.is_suspended,false)
  ) then raise exception 'ACCOUNT_UNAVAILABLE'; end if;

  select * into v_chat
  from public.chats
  where invite_code=trim(coalesce(p_invite_code,''))
  for update;

  if not found then raise exception 'INVITE_NOT_FOUND'; end if;
  if v_chat.chat_type not in ('group','channel') then raise exception 'INVITE_NOT_ALLOWED'; end if;

  if exists (
    select 1 from public.chat_members cm
    where cm.chat_id=v_chat.id
      and public.limo_is_blocked_pair(v_user,cm.user_id)
  ) then raise exception 'INVITE_BLOCKED'; end if;

  insert into public.chat_members(chat_id,user_id,role)
  values(v_chat.id,v_user,case when v_chat.chat_type='channel' then 'subscriber' else 'member' end)
  on conflict do nothing;

  return v_chat.id;
end;
$$;

revoke all on function public.limo_join_chat_by_invite(text) from public, anon;
grant execute on function public.limo_join_chat_by_invite(text) to authenticated;