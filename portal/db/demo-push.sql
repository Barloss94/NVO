-- Test-only server push data. Never grant access to browser roles.
create table if not exists public.nvo_portal_demo_push_config(
 id smallint primary key check (id=1),
 enabled boolean not null default false,
 job_hash text not null check (job_hash ~ '^[0-9a-f]{64}$'),
 vapid_public text,
 vapid_private text,
 check ((vapid_public is null)=(vapid_private is null))
);
create table if not exists public.nvo_portal_demo_push_subscriptions(
 user_id uuid not null references auth.users(id) on delete cascade,
 identity_id text not null references public.nvo_portal_demo_identities(id) on delete cascade,
 endpoint_hash text not null check(endpoint_hash ~ '^[a-f0-9]{64}$'),
 subscription jsonb not null check(jsonb_typeof(subscription)='object' and octet_length(subscription::text)<=4096),
 expires_at timestamptz not null,
 primary key(user_id,identity_id,endpoint_hash)
);
create table if not exists public.nvo_portal_demo_push_deliveries(
 user_id uuid not null references auth.users(id) on delete cascade,
 identity_id text not null references public.nvo_portal_demo_identities(id) on delete cascade,
 endpoint_hash text not null check(endpoint_hash ~ '^[a-f0-9]{64}$'),
 reminder_key text not null check(reminder_key ~ '^[a-f0-9]{64}$'),
 due_at timestamptz not null,
 status text not null default 'claimed' check(status in ('claimed','sent','failed')),
 primary key(user_id,identity_id,endpoint_hash,reminder_key)
);
alter table public.nvo_portal_demo_push_config enable row level security;
alter table public.nvo_portal_demo_push_subscriptions enable row level security;
alter table public.nvo_portal_demo_push_deliveries enable row level security;
revoke all on public.nvo_portal_demo_push_config,public.nvo_portal_demo_push_subscriptions,public.nvo_portal_demo_push_deliveries from public,anon,authenticated;
grant select,insert,update,delete on public.nvo_portal_demo_push_config,public.nvo_portal_demo_push_subscriptions,public.nvo_portal_demo_push_deliveries to service_role;
create index if not exists nvo_demo_push_expires on public.nvo_portal_demo_push_subscriptions(expires_at);
create index if not exists nvo_demo_push_due on public.nvo_portal_demo_push_deliveries(due_at);
-- Generate a separate job credential entirely inside the DB. Do not copy it to a client.
do $$
begin
 if not exists (select 1 from vault.decrypted_secrets where name='nvo_portal_demo_reminder_job') then
  perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'nvo_portal_demo_reminder_job');
 end if;
 insert into public.nvo_portal_demo_push_config(id,job_hash)
 select 1,encode(extensions.digest(decrypted_secret,'sha256'),'hex') from vault.decrypted_secrets where name='nvo_portal_demo_reminder_job'
 on conflict (id) do nothing;
end $$;
