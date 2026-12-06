create table if not exists public.limo_password_recovery_codes (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 created_by uuid not null references auth.users(id) on delete restrict,
 code_hash text not null, code_salt text not null,
 created_at timestamptz not null default now(), expires_at timestamptz not null,
 used_at timestamptz, revoked_at timestamptz,
 attempts integer not null default 0 check (attempts between 0 and 5)
);
create index if not exists limo_password_recovery_codes_user_active_idx on public.limo_password_recovery_codes(user_id,created_at desc) where used_at is null and revoked_at is null;
create table if not exists public.limo_password_recovery_audit (
 id bigint generated always as identity primary key,
 actor_user_id uuid references auth.users(id) on delete set null,
 target_user_id uuid references auth.users(id) on delete set null,
 action text not null check (action in ('issued','redeemed','failed','revoked')),
 details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
alter table public.limo_password_recovery_codes enable row level security;
alter table public.limo_password_recovery_audit enable row level security;
revoke all on public.limo_password_recovery_codes from anon, authenticated;
revoke all on public.limo_password_recovery_audit from anon, authenticated;
grant all on public.limo_password_recovery_codes to service_role;
grant all on public.limo_password_recovery_audit to service_role;
grant usage,select on sequence public.limo_password_recovery_audit_id_seq to service_role;