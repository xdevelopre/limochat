-- Limo Chat 2.17.3: revoke every other device session while preserving the caller's current device.
-- Additive, owner-scoped RPC. No existing sessions or user data are deleted.
begin;

create or replace function public.limo_revoke_other_device_sessions(
  p_current_session_id uuid
) returns integer
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_count integer := 0;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if p_current_session_id is null then
    raise exception 'CURRENT_SESSION_REQUIRED' using errcode = '22023';
  end if;

  -- Fail closed: never revoke other sessions unless the caller proves that
  -- the supplied current session is registered, belongs to auth.uid(), and active.
  perform 1
    from public.limo_device_sessions
   where id = p_current_session_id
     and user_id = v_user_id
     and revoked_at is null
   for update;
  if not found then
    raise exception 'CURRENT_SESSION_NOT_ACTIVE' using errcode = '42501';
  end if;

  update public.limo_device_sessions
     set revoked_at = coalesce(revoked_at, now()),
         last_seen_at = now()
   where user_id = v_user_id
     and id <> p_current_session_id
     and revoked_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.limo_revoke_other_device_sessions(uuid) from public, anon;
grant execute on function public.limo_revoke_other_device_sessions(uuid) to authenticated;

insert into public.limo_schema_migrations(version, notes)
values ('2.17.3', 'Owner-scoped bulk device-session revocation preserving the verified current session')
on conflict (version) do update set notes = excluded.notes;

commit;
