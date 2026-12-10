-- Fix FK timing: auth.users must exist before the private phone mapping is inserted.
alter table public.limo_bale_phone_challenges
  drop constraint if exists limo_bale_phone_challenges_auth_user_id_fkey;

create or replace function private.limo_require_bale_phone_verification()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_challenge_id uuid;
  v_phone text;
  v_username text;
begin
  if coalesce(new.raw_app_meta_data->>'limo_phone_verification_exempt', 'false') = 'true' then
    return new;
  end if;

  begin
    v_challenge_id := nullif(new.raw_user_meta_data->>'phone_challenge_id', '')::uuid;
  exception when others then
    v_challenge_id := null;
  end;

  v_username := lower(coalesce(new.raw_user_meta_data->>'username', ''));
  if v_challenge_id is null or v_username !~ '^[a-z0-9_.]{3,24}$' then
    raise exception 'LIMO_PHONE_VERIFICATION_REQUIRED'
      using errcode = '23514',
            detail = 'A valid, unconsumed Bale phone-verification challenge is required for new accounts.';
  end if;

  update public.limo_bale_phone_challenges c
     set status = 'claimed',
         auth_user_id = new.id,
         claimed_at = now(),
         updated_at = now()
   where c.id = v_challenge_id
     and c.status = 'verified'
     and c.verified_until > now()
     and c.auth_user_id is null
     and c.requested_username = v_username
     and lower(coalesce(new.email, '')) = v_username || '@limochat.app'
  returning c.phone_e164 into v_phone;

  if v_phone is null then
    raise exception 'LIMO_PHONE_VERIFICATION_REQUIRED'
      using errcode = '23514',
            detail = 'The phone-verification challenge is invalid, expired, already used, or bound to another username.';
  end if;

  return new;
end;
$function$;

create or replace function private.limo_record_verified_phone_number()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_challenge_id uuid;
  v_phone text;
begin
  begin
    v_challenge_id := nullif(new.raw_user_meta_data->>'phone_challenge_id', '')::uuid;
  exception when others then
    v_challenge_id := null;
  end;

  if v_challenge_id is null then
    if coalesce(new.raw_app_meta_data->>'limo_phone_verification_exempt', 'false') = 'true' then
      return new;
    end if;
    raise exception 'LIMO_PHONE_VERIFICATION_REQUIRED'
      using errcode = '23514';
  end if;

  select c.phone_e164 into v_phone
    from public.limo_bale_phone_challenges c
   where c.id = v_challenge_id
     and c.status = 'claimed'
     and c.auth_user_id = new.id;

  if v_phone is null then
    raise exception 'LIMO_PHONE_VERIFICATION_REQUIRED'
      using errcode = '23514';
  end if;

  insert into public.limo_verified_phone_numbers(user_id, phone_e164, challenge_id, verified_at)
  values(new.id, v_phone, v_challenge_id, now());

  return new;
exception
  when unique_violation then
    raise exception 'LIMO_PHONE_ALREADY_REGISTERED'
      using errcode = '23505',
            detail = 'This phone number is already linked to a Limo Chat account.';
end;
$function$;

revoke all on function private.limo_require_bale_phone_verification() from public, anon, authenticated;
revoke all on function private.limo_record_verified_phone_number() from public, anon, authenticated;

drop trigger if exists limo_record_verified_phone_number on auth.users;
create trigger limo_record_verified_phone_number
after insert on auth.users
for each row execute function private.limo_record_verified_phone_number();
