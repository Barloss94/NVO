-- Registry for virtual identities controlled by the parent test session; no Auth users.
create table if not exists public.nvo_portal_demo_identities (
 id text primary key,
 role text not null check (role in ('admin','planner','coordinator','employee')),
 employee_id text unique,
 enabled boolean not null default false
);
alter table public.nvo_portal_demo_identities enable row level security;
revoke all on public.nvo_portal_demo_identities from public, anon, authenticated;
grant select,insert,update,delete on public.nvo_portal_demo_identities to service_role;
insert into public.nvo_portal_demo_identities(id,role,employee_id) values
 ('admin','admin',null),('planner','planner',null),
 ('coordinator-1','coordinator','m7'),('coordinator-2','coordinator','m8'),
 ('employee-1','employee','m1'),('employee-2','employee','m2'),('employee-3','employee','m3'),
 ('employee-4','employee','m4'),('employee-5','employee','m5'),('employee-6','employee','m6')
on conflict (id) do nothing;
-- Enable only after the new demo frontend is available:
-- update public.nvo_portal_demo_identities set enabled=true;
-- For rollback or production cutover:
-- update public.nvo_portal_demo_identities set enabled=false;
-- Set NVO_PORTAL_DEMO_DISABLED=true on the function, before production deployment.
