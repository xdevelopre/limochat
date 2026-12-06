-- Limo Life 2.20: enforce the 20-interest limit inside PostgreSQL.
begin;

create or replace function public.limo_life_enforce_interest_limit()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  current_count integer;
begin
  if new.user_id is distinct from auth.uid() then
    raise exception using errcode = '42501', message = 'LIMO_LIFE_OWNER_MISMATCH';
  end if;

  -- Serialize concurrent inserts for the same owner so requests cannot
  -- both pass the count check and exceed the limit.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));

  -- An upsert that ignores a duplicate should not be rejected at the limit.
  if exists (
    select 1
    from public.limo_life_interests i
    where i.user_id = new.user_id
      and i.interest = new.interest
  ) then
    return new;
  end if;

  select count(*) into current_count
  from public.limo_life_interests i
  where i.user_id = new.user_id;

  if current_count >= 20 then
    raise exception using errcode = '23514', message = 'LIMO_LIFE_INTEREST_LIMIT';
  end if;

  return new;
end;
$$;

revoke all on function public.limo_life_enforce_interest_limit() from public, anon;
grant execute on function public.limo_life_enforce_interest_limit() to authenticated;

drop trigger if exists limo_life_interest_limit_before_insert on public.limo_life_interests;
create trigger limo_life_interest_limit_before_insert
before insert on public.limo_life_interests
for each row
execute function public.limo_life_enforce_interest_limit();

commit;
