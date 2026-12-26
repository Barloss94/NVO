-- B02c: isolated virtual sessions, not Supabase Auth sessions.
create table if not exists public.nvo_portal_demo_identity_sessions (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 identity_id text not null references public.nvo_portal_demo_identities(id) on delete cascade,
 created_at timestamptz not null,
 expires_at timestamptz not null check (expires_at > created_at),
 revoked_at timestamptz
);
create index if not exists nvo_portal_demo_identity_sessions_owner on public.nvo_portal_demo_identity_sessions(user_id,identity_id,expires_at);
alter table public.nvo_portal_demo_identity_sessions enable row level security;
revoke all on public.nvo_portal_demo_identity_sessions from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.nvo_portal_demo_identity_sessions to service_role;
-- Disable the B02c flag or restore the previous Edge package for rollback.
-- No actual Auth user/session or existing profile data is changed.
