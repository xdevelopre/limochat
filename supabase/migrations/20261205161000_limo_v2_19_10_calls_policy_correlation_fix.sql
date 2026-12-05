-- Limo Chat 2.19.10 follow-up: qualify chat_id to avoid inner-column shadowing in calls RLS.
begin;
drop policy if exists calls_insert_caller on public.calls;
create policy calls_insert_caller
on public.calls for insert to authenticated
with check (
  caller_id = (select auth.uid())
  and callee_id is not null
  and callee_id <> (select auth.uid())
  and status = 'ringing'
  and call_type in ('audio', 'video')
  and offer is null
  and answer is null
  and ended_at is null
  and exists (
    select 1 from public.chats c
    where c.id = calls.chat_id and c.chat_type = 'private'
  )
  and (select count(*) from public.chat_members cm where cm.chat_id = calls.chat_id) = 2
  and exists (
    select 1 from public.chat_members cm
    where cm.chat_id = calls.chat_id and cm.user_id = (select auth.uid())
  )
  and exists (
    select 1 from public.chat_members cm
    where cm.chat_id = calls.chat_id and cm.user_id = calls.callee_id
  )
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and not coalesce(p.is_suspended, false)
      and btrim(calls.caller_name) = btrim(coalesce(nullif(p.display_name, ''), p.username, ''))
  )
  and exists (
    select 1 from public.profiles p
    where p.id = calls.callee_id and not coalesce(p.is_suspended, false)
  )
  and not exists (
    select 1 from public.user_blocks b
    where (b.user_id = (select auth.uid()) and b.blocked_user_id = calls.callee_id)
       or (b.user_id = calls.callee_id and b.blocked_user_id = (select auth.uid()))
  )
);
commit;
