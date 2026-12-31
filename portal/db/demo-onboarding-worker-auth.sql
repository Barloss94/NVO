-- Additive migration. No long-lived bearer token in the pg_net request queue.
begin;
create table public.nvo_portal_demo_onboarding_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  ticket_hash text check(ticket_hash is null or ticket_hash ~ '^[0-9a-f]{64}$'),
  ticket_until timestamptz,
  check((ticket_hash is null)=(ticket_until is null))
);
insert into public.nvo_portal_demo_onboarding_control(singleton) values(true);
alter table public.nvo_portal_demo_onboarding_control enable row level security;
revoke all on public.nvo_portal_demo_onboarding_control from public,anon,authenticated;
grant select,update on public.nvo_portal_demo_onboarding_control to service_role;
create function public.nvo_onboarding_is_enabled() returns boolean
language sql stable security invoker set search_path='' as $$
 select coalesce((select enabled from public.nvo_portal_demo_onboarding_control where singleton),false);
$$;
-- Consume the hash of one valid, short-lived ticket exactly once.
create function public.nvo_onboarding_consume_ticket(p_hash text) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 update public.nvo_portal_demo_onboarding_control
 set ticket_hash=null,ticket_until=null
 where singleton and enabled and ticket_hash=p_hash and ticket_until>now();
 return found;
end $$;
-- Invoker is the privileged scheduler; clients and the service API cannot issue tickets.
-- Pass a fixed, reviewed project URL in the cron definition.
create function public.nvo_onboarding_dispatch(p_url text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare token text; cfg public.nvo_portal_demo_onboarding_control;
begin
 select * into cfg from public.nvo_portal_demo_onboarding_control where singleton for update;
 if not found or not cfg.enabled or (cfg.ticket_until is not null and cfg.ticket_until>now()) then return false; end if;
 if exists(select 1 from public.nvo_portal_demo_onboarding_files where scan_status='scanning' and lease_until>now()) then return false; end if;
 if not exists(select 1 from public.nvo_portal_demo_onboarding_files
   where (scan_status='waiting' and next_attempt_at<=now())
      or (scan_status in ('uploading','scanning') and lease_until<=now())) then return false; end if;
 token:=encode(extensions.gen_random_bytes(32),'hex');
 update public.nvo_portal_demo_onboarding_control
 set ticket_hash=encode(extensions.digest(token,'sha256'),'hex'),ticket_until=now()+interval '60 seconds'
 where singleton;
 perform net.http_post(url:=p_url,headers:=jsonb_build_object('Content-Type','application/json','x-nvo-onboarding-job',token),body:='{}'::jsonb,timeout_milliseconds:=125000);
 return true;
end $$;
revoke all on function public.nvo_onboarding_is_enabled(),public.nvo_onboarding_consume_ticket(text),public.nvo_onboarding_dispatch(text) from public,anon,authenticated,service_role;
grant execute on function public.nvo_onboarding_is_enabled(),public.nvo_onboarding_consume_ticket(text) to service_role;
commit;
