begin;

-- Keep helper RPCs from answering questions about another user's private membership or block state.
create or replace function public.is_chat_member(target_chat uuid, target_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path to ''
as $function$
  select auth.uid() is not null
     and target_user is not distinct from auth.uid()
     and exists (select 1 from public.chat_members cm where cm.chat_id = target_chat and cm.user_id = auth.uid());
$function$;

create or replace function public.is_call_participant(target_call uuid, target_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path to ''
as $function$
  select auth.uid() is not null
     and target_user is not distinct from auth.uid()
     and exists (select 1 from public.calls c where c.id = target_call and auth.uid() in (c.caller_id, c.callee_id));
$function$;

create or replace function public.limo_is_blocked_pair(p_user_a uuid, p_user_b uuid)
returns boolean language sql stable security definer set search_path to ''
as $function$
  select auth.uid() is not null
     and auth.uid() in (p_user_a, p_user_b)
     and exists (
       select 1 from public.user_blocks ub
       where (ub.user_id = p_user_a and ub.blocked_user_id = p_user_b)
          or (ub.user_id = p_user_b and ub.blocked_user_id = p_user_a)
     );
$function$;

create or replace function public.can_send_to_chat(target_chat uuid, sender uuid default auth.uid())
returns boolean language sql stable security definer set search_path to ''
as $function$
  select auth.uid() is not null
     and sender is not distinct from auth.uid()
     and exists (select 1 from public.profiles p where p.id = auth.uid() and not coalesce(p.is_suspended, false))
     and public.is_chat_member(target_chat, auth.uid())
     and not exists (
       select 1 from public.chat_members recipient
       where recipient.chat_id = target_chat
         and recipient.user_id <> auth.uid()
         and public.limo_is_blocked_pair(auth.uid(), recipient.user_id)
     );
$function$;

revoke all on function public.is_chat_member(uuid, uuid) from public, anon;
grant execute on function public.is_chat_member(uuid, uuid) to authenticated;
revoke all on function public.is_call_participant(uuid, uuid) from public, anon;
grant execute on function public.is_call_participant(uuid, uuid) to authenticated;
revoke all on function public.limo_is_blocked_pair(uuid, uuid) from public, anon;
grant execute on function public.limo_is_blocked_pair(uuid, uuid) to authenticated;
revoke all on function public.can_send_to_chat(uuid, uuid) from public, anon;
grant execute on function public.can_send_to_chat(uuid, uuid) to authenticated;

-- One insert policy must enforce every message guard; permissive policies combine with OR.
drop policy if exists messages_member_insert on public.messages;
drop policy if exists messages_insert_members on public.messages;
create policy messages_insert_members on public.messages for insert to authenticated
with check (sender_id = (select auth.uid()) and public.can_send_to_chat(chat_id, (select auth.uid())));

drop policy if exists global_messages_insert_own on public.global_messages;
drop policy if exists global_messages_insert on public.global_messages;
create policy global_messages_insert on public.global_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and not coalesce(p.is_suspended, false))
);

-- Remove permissive ALL policies that were bypassing the stricter call/ICE insert rules.
drop policy if exists calls_participants on public.calls;
drop policy if exists ice_call_participants on public.call_ice_candidates;

drop policy if exists calls_insert_caller on public.calls;
create policy calls_insert_caller on public.calls for insert to authenticated
with check (
  caller_id = (select auth.uid())
  and callee_id is not null and callee_id <> (select auth.uid())
  and status = 'ringing' and call_type in ('audio', 'video')
  and offer is null and answer is null and ended_at is null
  and exists (select 1 from public.chats c where c.id = calls.chat_id and c.chat_type = 'private')
  and (select count(*) from public.chat_members cm where cm.chat_id = calls.chat_id) = 2
  and exists (select 1 from public.chat_members cm where cm.chat_id = calls.chat_id and cm.user_id = (select auth.uid()))
  and exists (select 1 from public.chat_members cm where cm.chat_id = calls.chat_id and cm.user_id = calls.callee_id)
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and not coalesce(p.is_suspended, false)
      and btrim(calls.caller_name) = btrim(coalesce(nullif(p.display_name, ''), p.username, ''))
  )
  and exists (select 1 from public.profiles p where p.id = calls.callee_id and not coalesce(p.is_suspended, false))
  and not exists (
    select 1 from public.user_blocks b
    where (b.user_id = (select auth.uid()) and b.blocked_user_id = calls.callee_id)
       or (b.user_id = calls.callee_id and b.blocked_user_id = (select auth.uid()))
  )
);

-- Clients only need these call mutations. Participant identities and chat ownership remain immutable.
revoke all privileges on table public.calls from public, anon, authenticated;
grant select, insert on table public.calls to authenticated;
grant update (offer, answer, status, ended_at) on table public.calls to authenticated;

-- ICE candidates are append-only and readable only by the two call participants.
revoke all privileges on table public.call_ice_candidates from public, anon, authenticated;
grant select, insert on table public.call_ice_candidates to authenticated;

-- Members update only conversation previews; group metadata is not client-writable.
revoke update on table public.chats from public, anon, authenticated;
grant update (last_message, updated_at) on table public.chats to authenticated;

-- Per-user private message pins. Existing messages and shared conversation data are untouched.
create table if not exists public.limo_message_pins (
  user_id uuid not null references public.profiles(id) on delete cascade,
  chat_id uuid not null references public.chats(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  pinned_at timestamptz not null default now(),
  primary key (user_id, message_id)
);
create index if not exists limo_message_pins_user_chat_idx on public.limo_message_pins(user_id, chat_id, pinned_at desc);
alter table public.limo_message_pins enable row level security;
revoke all privileges on table public.limo_message_pins from public, anon, authenticated;
grant select on table public.limo_message_pins to authenticated;
drop policy if exists limo_message_pins_select_own on public.limo_message_pins;
create policy limo_message_pins_select_own on public.limo_message_pins for select to authenticated
using (user_id = (select auth.uid()));

create or replace function public.limo_toggle_message_pin(target_message uuid, target_scope text default 'private')
returns boolean language plpgsql security definer set search_path to 'pg_catalog', 'public', 'auth'
as $function$
declare
  v_user uuid := auth.uid();
  v_chat uuid;
  v_removed uuid;
begin
  if v_user is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  if target_message is null or coalesce(target_scope, 'private') <> 'private' then
    raise exception 'INVALID_PIN_TARGET' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text || ':' || target_message::text, 0));
  select m.chat_id into v_chat from public.messages m
   where m.id = target_message and (m.expires_at is null or m.expires_at > pg_catalog.now());
  if not found or v_chat is null then raise exception 'MESSAGE_NOT_FOUND_OR_EXPIRED' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.chat_members cm where cm.chat_id = v_chat and cm.user_id = v_user) then
    raise exception 'CHAT_MEMBERSHIP_REQUIRED' using errcode = '42501';
  end if;
  delete from public.limo_message_pins where user_id = v_user and message_id = target_message returning message_id into v_removed;
  if v_removed is not null then return false; end if;
  insert into public.limo_message_pins(user_id, chat_id, message_id) values (v_user, v_chat, target_message);
  return true;
end;
$function$;
revoke all on function public.limo_toggle_message_pin(uuid, text) from public, anon;
grant execute on function public.limo_toggle_message_pin(uuid, text) to authenticated;

insert into public.limo_schema_migrations(version, notes)
values ('2.19.10', 'Harden message/call RLS, restrict helper RPCs to the authenticated user, add private per-user message pins and least-privilege chat/call updates.')
on conflict (version) do update set notes = excluded.notes;

commit;
