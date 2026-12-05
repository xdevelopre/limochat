-- Limo Chat 2.06: restrict SECURITY DEFINER function access to anon/PUBLIC
DO $$
DECLARE r record; keep_auth boolean;
BEGIN
  FOR r IN
    SELECT p.oid,n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prosecdef
  LOOP
    keep_auth := has_function_privilege('authenticated',r.oid,'EXECUTE');
    EXECUTE format('REVOKE ALL ON FUNCTION %I.%I(%s) FROM PUBLIC, anon',r.nspname,r.proname,r.args);
    IF keep_auth THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %I.%I(%s) TO authenticated',r.nspname,r.proname,r.args); END IF;
  END LOOP;
END $$;
insert into public.limo_schema_migrations(version,notes)
values ('2.06','Harden SECURITY DEFINER RPC exposure: revoke PUBLIC/anon; preserve existing authenticated client grants')
on conflict (version) do nothing;
