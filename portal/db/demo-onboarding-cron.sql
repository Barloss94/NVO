-- Replace the placeholder with the reviewed project-specific HTTPS Edge URL.
-- Apply after demo-onboarding.sql and demo-onboarding-worker-auth.sql.
-- Until the database feature switch is enabled, this job cannot send anything.
select cron.schedule('nvo-demo-onboarding-scan','10 seconds',$job$
 select public.nvo_onboarding_dispatch('https://PROJECT_REF.supabase.co/functions/v1/nvo-portal-demo/onboarding-scan-job');
$job$);
-- Initial activation (demo only, after deploy and tests):
-- update public.nvo_portal_demo_onboarding_control set enabled=true where singleton;
-- Rollback: set enabled=false,ticket_hash=null,ticket_until=null and unschedule.
