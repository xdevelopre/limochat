-- Follow-up ACL hardening for Limo Chat profile social interactions.
-- Run after limo-profile-content-social-interactions-v2.22.13.sql.
revoke all on table public.limo_profile_content_interactions from anon, public;
grant select, insert, delete on table public.limo_profile_content_interactions to authenticated;
