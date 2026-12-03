-- Protect poll integrity after users have voted.
create or replace function public.limo_guard_decision_poll_update()
returns trigger language plpgsql set search_path=''
as $$
begin
 if new.options is distinct from old.options and exists(select 1 from public.limo_decision_votes v where v.poll_id=old.id) then
  raise exception 'POLL_OPTIONS_LOCKED_AFTER_VOTES';
 end if;
 if old.is_open=false and new.is_open=true then raise exception 'POLL_CANNOT_BE_REOPENED'; end if;
 return new;
end;
$$;
revoke all on function public.limo_guard_decision_poll_update() from public,anon,authenticated;
drop trigger if exists limo_guard_decision_poll_update_before_update on public.limo_decision_polls;
create trigger limo_guard_decision_poll_update_before_update before update on public.limo_decision_polls
for each row execute function public.limo_guard_decision_poll_update();
