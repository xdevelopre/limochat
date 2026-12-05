-- LIMO CHAT 2.05 — archived chats, per-chat read cursors and Web Push subscriptions
-- Additive only. Back up before applying. Safe to re-run.
begin;

alter table public.chat_states
  add column if not exists archived boolean not null default false;

create table if not exists public.chat_read_states (
  user_id uuid not null references public.profiles(id) on delete cascade,
  chat_key text not null,
  last_read_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, chat_key)
);

alter table public.chat_read_states enable row level security;
drop policy if exists limo_chat_read_states_select_self on public.chat_read_states;
create policy limo_chat_read_states_select_self on public.chat_read_states
  for select to authenticated using (user_id = auth.uid());
drop policy if exists limo_chat_read_states_insert_self on public.chat_read_states;
create policy limo_chat_read_states_insert_self on public.chat_read_states
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists limo_chat_read_states_update_self on public.chat_read_states;
create policy limo_chat_read_states_update_self on public.chat_read_states
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.chat_read_states to authenticated;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists limo_push_subscriptions_select_self on public.push_subscriptions;
create policy limo_push_subscriptions_select_self on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
drop policy if exists limo_push_subscriptions_insert_self on public.push_subscriptions;
create policy limo_push_subscriptions_insert_self on public.push_subscriptions
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists limo_push_subscriptions_update_self on public.push_subscriptions;
create policy limo_push_subscriptions_update_self on public.push_subscriptions
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists limo_push_subscriptions_delete_self on public.push_subscriptions;
create policy limo_push_subscriptions_delete_self on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.push_subscriptions to authenticated;


-- Match the reaction selector to the server-side allowlist (toggle one reaction per user).
create or replace function public.react_to_message(target_message uuid,target_global boolean,reaction text)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_sender uuid; v_chat uuid; v_reactions jsonb; v_key text := auth.uid()::text;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode='42501'; end if;
  if reaction not in ('❤️','😂','👍','👎','😮','😢','🔥','🥰','😁','👏','🙏','🎉') then raise exception 'REACTION_NOT_ALLOWED' using errcode='22023'; end if;
  if target_global then
    select sender_id,reactions into v_sender,v_reactions from public.global_messages where id=target_message and (expires_at is null or expires_at>now()) for update;
    if v_sender is null then raise exception 'MESSAGE_NOT_FOUND'; end if;
    if public.limo_is_blocked_pair(auth.uid(),v_sender) then raise exception 'USER_BLOCKED' using errcode='42501'; end if;
    if v_reactions ? v_key and v_reactions->>v_key=reaction then v_reactions:=v_reactions-v_key;
    else v_reactions:=jsonb_set(coalesce(v_reactions,'{}'::jsonb),array[v_key],to_jsonb(reaction),true); end if;
    update public.global_messages set reactions=v_reactions where id=target_message;
  else
    select sender_id,chat_id,reactions into v_sender,v_chat,v_reactions from public.messages where id=target_message and (expires_at is null or expires_at>now()) for update;
    if v_sender is null or not public.limo_is_chat_member(v_chat) then raise exception 'MESSAGE_NOT_FOUND_OR_FORBIDDEN' using errcode='42501'; end if;
    if public.limo_is_blocked_pair(auth.uid(),v_sender) then raise exception 'USER_BLOCKED' using errcode='42501'; end if;
    if v_reactions ? v_key and v_reactions->>v_key=reaction then v_reactions:=v_reactions-v_key;
    else v_reactions:=jsonb_set(coalesce(v_reactions,'{}'::jsonb),array[v_key],to_jsonb(reaction),true); end if;
    update public.messages set reactions=v_reactions where id=target_message;
  end if;
  return v_reactions;
end;
$$;
revoke all on function public.react_to_message(uuid,boolean,text) from public,anon;
grant execute on function public.react_to_message(uuid,boolean,text) to authenticated;

insert into public.limo_schema_migrations(version, notes)
values ('2.05', 'Archive flag, per-chat unread read cursors and authenticated Web Push subscription storage')
on conflict (version) do update set notes = excluded.notes;
commit;
