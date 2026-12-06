-- One-time support login: keep Supabase's genuine magic-link token server-side.
-- The support code is exchanged for a real user session; the user's password is untouched.
alter table public.limo_password_recovery_codes
  add column if not exists auth_token_hash text;

revoke all on public.limo_password_recovery_codes from anon, authenticated;
grant all on public.limo_password_recovery_codes to service_role;
