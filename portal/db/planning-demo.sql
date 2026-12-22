-- Isolated synthetic planning workspace; browser roles have no privileges.
create table if not exists public.nvo_portal_demo_planning (
 user_id uuid primary key references auth.users(id),
 version integer not null check (version >= 1),
 state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 500000),
 updated_at timestamptz not null default now()
);
alter table public.nvo_portal_demo_planning enable row level security;
revoke all on public.nvo_portal_demo_planning from public, anon, authenticated;
grant select,insert,update on public.nvo_portal_demo_planning to service_role;
