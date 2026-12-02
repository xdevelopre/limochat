-- Limo Chat 2.05 security hardening (separate from the 2.05 feature schema migration)
DROP POLICY IF EXISTS messages_read_members ON public.messages;
DROP POLICY IF EXISTS global_messages_read_authenticated ON public.global_messages;
DROP POLICY IF EXISTS "Enable insert for all users" ON public.messages_legacy_backup;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.messages_legacy_backup;
REVOKE ALL PRIVILEGES ON TABLE public.messages_legacy_backup FROM anon,authenticated;
DROP POLICY IF EXISTS limo_chat_media_insert ON storage.objects;
REVOKE ALL ON FUNCTION public.limo_dispatch_scheduled_messages() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.limo_dispatch_scheduled_messages() TO service_role;
INSERT INTO public.limo_schema_migrations(version,notes)
VALUES ('2.05','Security hardening: message expiry policies, scheduled dispatcher ACL, legacy backup exposure, premium media upload policy')
ON CONFLICT(version) DO UPDATE SET notes=excluded.notes;
