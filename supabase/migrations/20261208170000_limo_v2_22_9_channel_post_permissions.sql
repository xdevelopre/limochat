create or replace function public.can_send_to_chat(target_chat uuid, sender uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select auth.uid() is not null
     and sender is not distinct from auth.uid()
     and exists (
       select 1
       from public.profiles p
       where p.id = auth.uid()
         and not coalesce(p.is_suspended, false)
     )
     and public.is_chat_member(target_chat, auth.uid())
     and exists (
       select 1
       from public.chats c
       where c.id = target_chat
         and (
           c.chat_type <> 'channel'
           or public.limo_can_manage_chat(target_chat)
         )
     )
     and not exists (
       select 1
       from public.chat_members recipient
       where recipient.chat_id = target_chat
         and recipient.user_id <> auth.uid()
         and public.limo_is_blocked_pair(auth.uid(), recipient.user_id)
     );
$function$;