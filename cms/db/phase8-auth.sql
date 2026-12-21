begin;
create table public.nvo_cms_passkeys (
 credential_id text primary key check(length(credential_id) between 1 and 2048),
 user_id uuid not null references public.nvo_cms_members(user_id),
 public_key text not null,
 counter bigint not null check(counter>=0),
 transports jsonb not null default '[]',
 created_at timestamptz not null default now()
);
create table public.nvo_cms_challenges (
 id uuid primary key default gen_random_uuid(),
 purpose text not null check(purpose in ('email','login','register')),
 user_id uuid references public.nvo_cms_members(user_id),
 session_hash text,
 proof text not null,
 expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
create index nvo_cms_passkeys_user_idx on public.nvo_cms_passkeys(user_id);
create index nvo_cms_challenges_expires_idx on public.nvo_cms_challenges(expires_at);
alter table public.nvo_cms_passkeys enable row level security;
alter table public.nvo_cms_challenges enable row level security;
revoke all on public.nvo_cms_passkeys,public.nvo_cms_challenges from public,anon,authenticated;
grant select,insert,update,delete on public.nvo_cms_passkeys,public.nvo_cms_challenges to service_role;
-- One-time initial enrollment must be explicitly permitted during verified onboarding.
alter table public.nvo_cms_members add column enroll_until timestamptz;
commit;
