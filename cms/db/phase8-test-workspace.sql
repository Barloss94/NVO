-- Isolated exercise workspace; deliberately cannot authorize production or create releases.
begin;
create table public.nvo_cms_test_workspaces (
 user_id uuid primary key references auth.users(id) on delete cascade,
 version integer not null default 1 check(version>0),
 drafts jsonb not null check(jsonb_typeof(drafts)='array' and octet_length(drafts::text)<=524288),
 updated_at timestamptz not null default now()
);
create table public.nvo_cms_test_sessions (
 token_hash text primary key check(token_hash ~ '^[0-9a-f]{64}$'),
 user_id uuid not null references auth.users(id) on delete cascade,
 expires_at timestamptz not null
);
alter table public.nvo_cms_test_workspaces enable row level security;
alter table public.nvo_cms_test_sessions enable row level security;
revoke all on public.nvo_cms_test_workspaces,public.nvo_cms_test_sessions from public,anon,authenticated;
grant select,insert,update,delete on public.nvo_cms_test_workspaces,public.nvo_cms_test_sessions to service_role;
commit;
