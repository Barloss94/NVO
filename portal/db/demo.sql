-- Isolated test data only. No privileges for browser roles.
create table if not exists public.nvo_portal_demo_uploads (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  route text not null,
  plan text not null,
  post text not null default '',
  name text not null check (length(name) between 1 and 120),
  bytes integer not null check (bytes between 1 and 26214400),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  context jsonb not null,
  scan_status text not null default 'waiting' check (scan_status in ('waiting','clean','blocked','error')),
  reviewed boolean not null default false
);
alter table public.nvo_portal_demo_uploads enable row level security;
revoke all on public.nvo_portal_demo_uploads from public, anon, authenticated;
grant select,insert,update,delete on public.nvo_portal_demo_uploads to service_role;
create index if not exists nvo_portal_demo_uploads_user_created on public.nvo_portal_demo_uploads(user_id,created_at desc);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('nvo-portal-demo-quarantine','nvo-portal-demo-quarantine',false,26214400,array['application/octet-stream'])
on conflict(id) do nothing;
-- Deny browser roles even when another permissive Storage policy exists.
create policy nvo_portal_demo_quarantine_deny on storage.objects
as restrictive for all to anon,authenticated
using (bucket_id <> 'nvo-portal-demo-quarantine')
with check (bucket_id <> 'nvo-portal-demo-quarantine');
