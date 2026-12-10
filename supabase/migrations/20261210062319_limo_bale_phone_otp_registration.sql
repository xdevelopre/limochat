-- Bale phone OTP registration challenge storage and Auth signup gate.
-- A later migration moves the phone mapping insert to an AFTER INSERT trigger,
-- because the auth.users row does not exist yet inside a BEFORE INSERT trigger.

create table if not exists public.limo_bale_phone_challenges (
  id uuid primary key default gen_random_uuid(),
  phone_e164 text not null,
  requested_username text not null,
  connect_code_hash text not null unique,
  poll_token_hash text not null,
  status text not null default 'created'
    check (status in ('created','awaiting_contact','sending_code','otp_sent','verified','claimed','expired','failed')),
  chat_id text,
  bale_user_id text,
  contact_verified_at timestamptz,
  otp_hash text,
  otp_expires_at timestamptz,
  attempts smallint not null default 0 check (attempts between 0 and 5),
  expires_at timestamptz not null,
  verified_until timestamptz,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists limo_bale_phone_challenges_phone_created_idx
  on public.limo_bale_phone_challenges (phone_e164, created_at desc);
create index if not exists limo_bale_phone_challenges_status_expiry_idx
  on public.limo_bale_phone_challenges (status, expires_at);

alter table public.limo_bale_phone_challenges enable row level security;
revoke all on table public.limo_bale_phone_challenges from public, anon, authenticated;
grant select, insert, update, delete on table public.limo_bale_phone_challenges to service_role;

create table if not exists public.limo_verified_phone_numbers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  phone_e164 text not null unique,
  challenge_id uuid not null unique references public.limo_bale_phone_challenges(id) on delete restrict,
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.limo_verified_phone_numbers enable row level security;
revoke all on table public.limo_verified_phone_numbers from public, anon, authenticated;
grant select, insert, update, delete on table public.limo_verified_phone_numbers to service_role;

comment on table public.limo_bale_phone_challenges is
  'Private registration challenge state for Bale-based phone verification. No anon/authenticated grants; service role only.';
comment on table public.limo_verified_phone_numbers is
  'Private phone-to-account mapping verified through the Bale bot. Never expose through profiles or user JWT metadata.';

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

  insert into public.limo_verified_phone_numbers (user_id, phone_e164, challenge_id, verified_at)
  values (new.id, v_phone, v_challenge_id, now());

  return new;
exception
  when unique_violation then
    raise exception 'LIMO_PHONE_ALREADY_REGISTERED'
      using errcode = '23505',
            detail = 'This phone number is already linked to a Limo Chat account.';
end;
$function$;

revoke all on function private.limo_require_bale_phone_verification() from public, anon, authenticated;

drop trigger if exists limo_require_bale_phone_verification on auth.users;
create trigger limo_require_bale_phone_verification
before insert on auth.users
for each row execute function private.limo_require_bale_phone_verification();
