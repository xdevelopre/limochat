alter table public.chat_states
  add column if not exists muted boolean not null default false;

create index if not exists chat_states_user_muted_idx
  on public.chat_states(user_id, muted)
  where muted is true;