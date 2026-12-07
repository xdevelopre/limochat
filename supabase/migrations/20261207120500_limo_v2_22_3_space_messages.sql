-- Limo Chat 2.22.3: secure, realtime chat messages for existing Limo Spaces.
-- Additive migration only. Existing spaces, members, tasks and notes remain untouched.

create table if not exists public.limo_space_messages (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.limo_spaces(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  sender_name text not null default '' check (char_length(sender_name) <= 100),
  text text not null check (char_length(btrim(text)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists limo_space_messages_space_created_idx
  on public.limo_space_messages(space_id, created_at desc);

alter table public.limo_space_messages enable row level security;

drop policy if exists limo_space_messages_read_member on public.limo_space_messages;
create policy limo_space_messages_read_member
  on public.limo_space_messages for select to authenticated
  using (public.limo_is_space_member(space_id) or public.limo_is_admin());

drop policy if exists limo_space_messages_insert_member on public.limo_space_messages;
create policy limo_space_messages_insert_member
  on public.limo_space_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.limo_is_space_member(space_id)
    and not exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.is_suspended
    )
  );

drop policy if exists limo_space_messages_delete_own on public.limo_space_messages;
create policy limo_space_messages_delete_own
  on public.limo_space_messages for delete to authenticated
  using (
    sender_id = (select auth.uid())
    or exists (
      select 1 from public.limo_spaces s
      where s.id = space_id and s.owner_id = (select auth.uid())
    )
    or public.limo_is_admin()
  );

create or replace function public.limo_space_messages_set_sender_name()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.sender_id is distinct from auth.uid() then
    raise exception 'INVALID_SPACE_MESSAGE_SENDER';
  end if;

  select coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.username), ''), 'کاربر')
    into new.sender_name
  from public.profiles p
  where p.id = auth.uid();

  if new.sender_name is null then
    new.sender_name := 'کاربر';
  end if;
  return new;
end;
$$;

drop trigger if exists limo_space_messages_author_guard on public.limo_space_messages;
create trigger limo_space_messages_author_guard
  before insert on public.limo_space_messages
  for each row execute function public.limo_space_messages_set_sender_name();

grant select, insert, delete on public.limo_space_messages to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'limo_space_messages'
     ) then
    alter publication supabase_realtime add table public.limo_space_messages;
  end if;
end;
$$;

insert into public.limo_schema_migrations(version, notes)
values ('2.22.3', 'Add member-only realtime chat messages to Limo Space; additive and data-preserving.')
on conflict (version) do nothing;
