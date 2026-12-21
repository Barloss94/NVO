-- Applies to the Supabase-provided RLS event trigger if present.
DO $$ BEGIN
 IF EXISTS (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='rls_auto_enable' and p.prorettype='event_trigger'::regtype and p.pronargs=0) THEN
  REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
 END IF;
END $$;
