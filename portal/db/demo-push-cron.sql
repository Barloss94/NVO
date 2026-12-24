-- Supabase's hosted scheduler. One minute cadence; no requests when no opt-in test device exists.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
-- Protect queued internal HTTP headers from browser roles.
revoke all on schema net from public,anon,authenticated;
revoke all on all tables in schema net from public,anon,authenticated;
select cron.schedule('nvo-portal-demo-reminders','* * * * *',$job$
 select net.http_post(
  url:='https://vihbxfezjfzjlklwpdtl.supabase.co/functions/v1/nvo-portal-demo/reminder-job',
  headers:=jsonb_build_object('Content-Type','application/json','X-NVO-Reminder-Job',(select decrypted_secret from vault.decrypted_secrets where name='nvo_portal_demo_reminder_job')),
  body:='{}'::jsonb,timeout_milliseconds:=30000
 )
 where exists(select 1 from public.nvo_portal_demo_push_config where id=1 and enabled)
 and exists(select 1 from public.nvo_portal_demo_push_subscriptions s join public.nvo_portal_demo_identities i on i.id=s.identity_id and i.enabled where s.expires_at>now())
$job$);
select cron.schedule('nvo-portal-demo-push-cleanup','15 3 * * *',$job$
 delete from public.nvo_portal_demo_push_subscriptions where expires_at<=now();
 delete from public.nvo_portal_demo_push_deliveries where due_at<now()-interval '7 days';
$job$);
-- Activation after deployment: update public.nvo_portal_demo_push_config set enabled=true where id=1;
-- Shutdown: update public.nvo_portal_demo_push_config set enabled=false where id=1;
-- select cron.unschedule('nvo-portal-demo-reminders'); select cron.unschedule('nvo-portal-demo-push-cleanup');
