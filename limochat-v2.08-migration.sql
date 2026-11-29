-- Limo Chat 2.08: Realtime notifications (repeat-safe)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='limo_notifications'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.limo_notifications';
  END IF;
END $$;
insert into public.limo_schema_migrations(version,notes)
values ('2.08','Enable Supabase Realtime delivery for per-user in-app notifications')
on conflict (version) do nothing;
