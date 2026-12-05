-- LimoChat diagnostics access hardening
-- Remove default table/sequence grants before granting the narrow client role.
revoke all privileges on table public.limo_client_logs from public, anon, authenticated;
grant insert, select on table public.limo_client_logs to authenticated;
revoke all privileges on sequence public.limo_client_logs_id_seq from public, anon, authenticated;
grant usage on sequence public.limo_client_logs_id_seq to authenticated;
