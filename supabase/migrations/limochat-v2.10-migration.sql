-- Limo Chat 2.10: complete schema required by archive, read cursors and Web Push.
alter table public.chat_states add column if not exists archived boolean not null default false;

create table if not exists public.chat_read_states (
  user_id uuid not null references public.profiles(id) on delete cascade,
  chat_key text not null,
  last_read_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(user_id,chat_key)
);
alter table public.chat_read_states enable row level security;
drop policy if exists limo_chat_read_states_select_self on public.chat_read_states;
drop policy if exists limo_chat_read_states_insert_self on public.chat_read_states;
drop policy if exists limo_chat_read_states_update_self on public.chat_read_states;
create policy limo_chat_read_states_select_self on public.chat_read_states for select to authenticated using(user_id=(select auth.uid()));
create policy limo_chat_read_states_insert_self on public.chat_read_states for insert to authenticated with check(user_id=(select auth.uid()));
create policy limo_chat_read_states_update_self on public.chat_read_states for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
grant select,insert,update on public.chat_read_states to authenticated;
create index if not exists chat_read_states_user_updated_idx on public.chat_read_states(user_id,updated_at desc);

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
drop policy if exists limo_push_subscriptions_insert_self on public.push_subscriptions;
drop policy if exists limo_push_subscriptions_update_self on public.push_subscriptions;
drop policy if exists limo_push_subscriptions_delete_self on public.push_subscriptions;
create policy limo_push_subscriptions_select_self on public.push_subscriptions for select to authenticated using(user_id=(select auth.uid()));
create policy limo_push_subscriptions_insert_self on public.push_subscriptions for insert to authenticated with check(user_id=(select auth.uid()));
create policy limo_push_subscriptions_update_self on public.push_subscriptions for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy limo_push_subscriptions_delete_self on public.push_subscriptions for delete to authenticated using(user_id=(select auth.uid()));
grant select,insert,update,delete on public.push_subscriptions to authenticated;

insert into public.limo_schema_migrations(version,notes)
values ('2.10','Create missing archive, per-chat read cursor and Web Push subscription schema required by app 2.05')
on conflict(version) do nothing;
