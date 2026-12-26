-- B01: independent private test preferences; no change to the roster or account model.
-- Deploy only to the existing NVO test project after candidate acceptance.
create table if not exists public.nvo_portal_demo_dashboard (
 user_id uuid not null references auth.users(id) on delete cascade,
 identity_id text not null references public.nvo_portal_demo_identities(id) on delete cascade,
 version integer not null check (version >= 1),
 preferences jsonb not null check (jsonb_typeof(preferences)='object' and octet_length(preferences::text)<=2048),
 birthday_opt_in boolean not null default false,
 updated_at timestamptz not null default now(),
 primary key (user_id,identity_id)
);
alter table public.nvo_portal_demo_dashboard enable row level security;
revoke all on public.nvo_portal_demo_dashboard from public,anon,authenticated,service_role;
grant select,insert,update on public.nvo_portal_demo_dashboard to service_role;
-- Reversible: turn off NVO_PORTAL_DASHBOARD_TEST or restore the old test function.
-- Leave saved personal settings in this isolated table until approved cleanup.
