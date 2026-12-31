-- Only after the schema and Edge Function have been deployed to the isolated demo
-- and the special worker secret is configured in Edge Functions AND Vault.
-- Vault names: nvo_onboarding_job_url (full functions/v1/nvo-portal-demo/onboarding-scan-job URL),
-- nvo_onboarding_job_secret (64 hexadecimal digits; distinct from the scan bearer token).
-- Check pg_cron, pg_net and Vault first. No project key or secret value is committed.
-- Run under the authorized scheduler role; restrict access to pg_net's request queue.
-- Schedule every 10 seconds, dispatch an HTTP request only if there is due work.
select cron.schedule('nvo-demo-onboarding-scan','10 seconds',$job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='nvo_onboarding_job_url'),
    headers := jsonb_build_object('Content-Type','application/json','x-nvo-onboarding-job',
              (select decrypted_secret from vault.decrypted_secrets where name='nvo_onboarding_job_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 125000
  )
  where exists (
    select 1 from public.nvo_portal_demo_onboarding_files
    where (scan_status='waiting' and next_attempt_at<=now())
       or (scan_status in ('uploading','scanning') and lease_until<=now())
  )
  and not exists (
    select 1 from public.nvo_portal_demo_onboarding_files
    where scan_status='scanning' and lease_until>now()
  )
  and (select count(*) from vault.decrypted_secrets where name='nvo_onboarding_job_url')=1
  and (select count(*) from vault.decrypted_secrets where name='nvo_onboarding_job_secret')=1;
$job$);
-- Rollback scheduler only: select cron.unschedule('nvo-demo-onboarding-scan');
-- Disable feature via NVO_PORTAL_ONBOARDING_TEST=false; do not remove stored files/rows.
