-- LimoChat 2.17.8: last-seen privacy and LEF v2 message envelope
-- Additive and repeat-safe. Existing profiles, sessions and encrypted messages are preserved.
begin;

alter table public.profiles
  add column if not exists show_last_seen boolean not null default true;

create or replace function public.limo_set_last_seen_visibility(p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path=public,auth
as $$
declare n integer;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode='42501';
  end if;
  update public.profiles
     set show_last_seen=coalesce(p_enabled,true), updated_at=now()
   where id=auth.uid();
  get diagnostics n=row_count;
  return n=1;
end;
$$;
revoke all on function public.limo_set_last_seen_visibility(boolean) from public,anon;
grant execute on function public.limo_set_last_seen_visibility(boolean) to authenticated;

create or replace function public.limo_get_presence(p_target_user uuid)
returns timestamptz
language sql
stable
security definer
set search_path=public,auth
as $$
  select case
    when p.public_profile
     and p.show_last_seen
     and not p.is_suspended
     and not exists (
       select 1 from public.user_blocks b
        where (b.user_id=p.id and b.blocked_user_id=auth.uid())
           or (b.user_id=auth.uid() and b.blocked_user_id=p.id)
     )
    then (
      select max(ds.last_seen_at)
      from public.limo_device_sessions ds
      where ds.user_id=p.id and ds.revoked_at is null
    )
    else null
  end
  from public.profiles p
  where p.id=p_target_user
    and auth.uid() is not null
    and p.id<>auth.uid();
$$;
revoke all on function public.limo_get_presence(uuid) from public,anon;
grant execute on function public.limo_get_presence(uuid) to authenticated;

alter table public.limo_secure_messages
  add column if not exists format_version smallint not null default 1;
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid='public.limo_secure_messages'::regclass
       and conname='limo_secure_messages_format_version_check'
  ) then
    alter table public.limo_secure_messages
      add constraint limo_secure_messages_format_version_check
      check (format_version in (1,2));
  end if;
end $$;

insert into public.limo_schema_migrations(version,notes)
values('2.17.8','Last-seen privacy controls and versioned Limo Encrypt Formula message envelopes')
on conflict(version) do update set notes=excluded.notes;

commit;
