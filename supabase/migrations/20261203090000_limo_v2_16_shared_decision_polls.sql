-- Limo Chat 2.16: shared community decision polls.
-- Additive only: does not modify existing chat, profile, or message rows.
create table if not exists public.limo_decision_polls (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete cascade,
  question text not null check (char_length(btrim(question)) between 3 and 160),
  options text[] not null check (cardinality(options) between 2 and 6),
  is_open boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  constraint limo_decision_polls_options_nonempty check (
    array_position(options, '') is null
  )
);
create index if not exists limo_decision_polls_created_idx
  on public.limo_decision_polls(created_at desc);
alter table public.limo_decision_polls enable row level security;
drop policy if exists limo_decision_polls_read_authenticated on public.limo_decision_polls;
drop policy if exists limo_decision_polls_insert_owner on public.limo_decision_polls;
drop policy if exists limo_decision_polls_update_owner on public.limo_decision_polls;
drop policy if exists limo_decision_polls_delete_owner on public.limo_decision_polls;
create policy limo_decision_polls_read_authenticated
  on public.limo_decision_polls for select to authenticated using (true);
create policy limo_decision_polls_insert_owner
  on public.limo_decision_polls for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy limo_decision_polls_update_owner
  on public.limo_decision_polls for update to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));
create policy limo_decision_polls_delete_owner
  on public.limo_decision_polls for delete to authenticated
  using (created_by = (select auth.uid()));
grant select, insert, update, delete on public.limo_decision_polls to authenticated;

create table if not exists public.limo_decision_votes (
  poll_id uuid not null references public.limo_decision_polls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index integer not null check (option_index between 0 and 5),
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);
create index if not exists limo_decision_votes_poll_idx
  on public.limo_decision_votes(poll_id);
alter table public.limo_decision_votes enable row level security;
drop policy if exists limo_decision_votes_read_authenticated on public.limo_decision_votes;
drop policy if exists limo_decision_votes_insert_self on public.limo_decision_votes;
create policy limo_decision_votes_read_authenticated
  on public.limo_decision_votes for select to authenticated using (true);
create policy limo_decision_votes_insert_self
  on public.limo_decision_votes for insert to authenticated
  with check (user_id = (select auth.uid()));
grant select, insert on public.limo_decision_votes to authenticated;

create or replace function public.limo_validate_decision_vote()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  option_count integer;
  poll_open boolean;
  poll_expiry timestamptz;
begin
  select cardinality(p.options), p.is_open, p.expires_at
    into option_count, poll_open, poll_expiry
  from public.limo_decision_polls p
  where p.id = new.poll_id;

  if not found then
    raise exception 'POLL_NOT_FOUND';
  end if;
  if not poll_open or (poll_expiry is not null and poll_expiry <= now()) then
    raise exception 'POLL_CLOSED';
  end if;
  if new.option_index < 0 or new.option_index >= option_count then
    raise exception 'INVALID_POLL_OPTION';
  end if;
  return new;
end;
$$;
revoke all on function public.limo_validate_decision_vote() from public, anon, authenticated;
drop trigger if exists limo_validate_decision_vote_before_insert on public.limo_decision_votes;
create trigger limo_validate_decision_vote_before_insert
  before insert on public.limo_decision_votes
  for each row execute function public.limo_validate_decision_vote();


create or replace function public.limo_guard_decision_poll_update()
returns trigger language plpgsql set search_path = ''
as $
begin
  if new.options is distinct from old.options and exists(select 1 from public.limo_decision_votes v where v.poll_id=old.id) then
    raise exception 'POLL_OPTIONS_LOCKED_AFTER_VOTES';
  end if;
  if old.is_open=false and new.is_open=true then raise exception 'POLL_CANNOT_BE_REOPENED'; end if;
  return new;
end;
$;
revoke all on function public.limo_guard_decision_poll_update() from public, anon, authenticated;
drop trigger if exists limo_guard_decision_poll_update_before_update on public.limo_decision_polls;
create trigger limo_guard_decision_poll_update_before_update before update on public.limo_decision_polls for each row execute function public.limo_guard_decision_poll_update();

-- Enable Postgres Changes for live refresh, without touching the realtime schema.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'limo_decision_polls'
  ) then
    alter publication supabase_realtime add table public.limo_decision_polls;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'limo_decision_votes'
  ) then
    alter publication supabase_realtime add table public.limo_decision_votes;
  end if;
end $$;
