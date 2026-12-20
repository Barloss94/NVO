-- Phase 8: private CMS foundation. No browser role can access CMS tables or RPCs.
begin;
create table public.nvo_cms_members (
 user_id uuid primary key references auth.users(id) on delete restrict,
 role text not null check (role in ('editor','reviewer','admin')),
 active boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.nvo_cms_entries (
 id uuid primary key default gen_random_uuid(),
 kind text not null check (kind in ('album','photo','news','vacancy','project','page','company','legal')),
 slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug)<=100),
 created_by uuid not null references public.nvo_cms_members(user_id),
 created_at timestamptz not null default now(),
 unique(kind,slug)
);
create table public.nvo_cms_revisions (
 id uuid primary key default gen_random_uuid(),
 entry_id uuid not null references public.nvo_cms_entries(id),
 version integer not null check(version>0),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=262144),
 status text not null default 'draft' check(status in ('draft','review','approved','rejected','released','superseded')),
 created_by uuid not null references public.nvo_cms_members(user_id),
 created_at timestamptz not null default now(),
 reviewed_by uuid references public.nvo_cms_members(user_id),
 reviewed_at timestamptz,
 unique(entry_id,version)
);
create table public.nvo_cms_assets (
 id uuid primary key default gen_random_uuid(),
 storage_path text not null unique,
 mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp','image/heic','image/heif')),
 bytes bigint not null check(bytes between 1 and 26214400),
 alt_text text not null default '',
 publication_cleared boolean not null default false,
 created_by uuid not null references public.nvo_cms_members(user_id),
 created_at timestamptz not null default now()
);
create table public.nvo_cms_releases (
 id uuid primary key default gen_random_uuid(),
 state text not null default 'queued' check(state in ('queued','building','failed','deployed')),
 manifest jsonb not null check(jsonb_typeof(manifest)='object'),
 created_by uuid not null references public.nvo_cms_members(user_id),
 created_at timestamptz not null default now(),
 deployed_at timestamptz,
 artifact_digest text
);
create table public.nvo_cms_audit (
 id bigint generated always as identity primary key,
 actor uuid references public.nvo_cms_members(user_id),
 action text not null,
 target uuid,
 details jsonb not null default '{}',
 created_at timestamptz not null default now()
);
-- A dedicated application session must be created only after verified authentication.
create table public.nvo_cms_sessions (
 token_hash text primary key check(token_hash ~ '^[a-f0-9]{64}$'),
 user_id uuid not null references public.nvo_cms_members(user_id),
 method text not null check(method in ('passkey','email')),
 created_at timestamptz not null default now(),
 last_seen timestamptz not null default now(),
 revoked_at timestamptz
);
create index nvo_cms_revisions_entry_idx on public.nvo_cms_revisions(entry_id,version desc);
create index nvo_cms_sessions_user_idx on public.nvo_cms_sessions(user_id);
create index nvo_cms_audit_actor_idx on public.nvo_cms_audit(actor);
create index nvo_cms_audit_time_idx on public.nvo_cms_audit(created_at);
-- Explicit denial, including authenticated Supabase Auth sessions: no session alone grants CMS access.
DO $$ declare t text; begin
 foreach t in array array['members','entries','revisions','assets','releases','audit','sessions'] loop
  execute format('alter table public.%I enable row level security', 'nvo_cms_'||t);
  execute format('revoke all on public.%I from public, anon, authenticated', 'nvo_cms_'||t);
  execute format('grant select,insert,update,delete on public.%I to service_role', 'nvo_cms_'||t);
 end loop;
end $$;
revoke update,delete on public.nvo_cms_audit from service_role;
revoke all on sequence public.nvo_cms_audit_id_seq from public, anon, authenticated;
grant usage,select on sequence public.nvo_cms_audit_id_seq to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('nvo-cms-private','nvo-cms-private',false,26214400,array['image/jpeg','image/png','image/webp','image/heic','image/heif']);
create policy nvo_cms_private_deny on storage.objects as restrictive for all to anon,authenticated using (bucket_id <> 'nvo-cms-private') with check (bucket_id <> 'nvo-cms-private');
-- Immutable versions are created on each save. Never mutate the payload of a submitted or approved version.
create function public.nvo_cms_save(p_actor uuid,p_kind text,p_slug text,p_payload jsonb,p_expected integer)
returns public.nvo_cms_revisions language plpgsql security invoker set search_path='' as $$
declare e public.nvo_cms_entries; r public.nvo_cms_revisions; v integer; role_name text;
begin
 select role into role_name from public.nvo_cms_members where user_id=p_actor and active;
 if role_name is null or (p_kind in ('legal','company') and role_name<>'admin') then raise exception 'forbidden' using errcode='42501'; end if;
 insert into public.nvo_cms_entries(kind,slug,created_by) values(p_kind,p_slug,p_actor) on conflict(kind,slug) do nothing;
 select * into e from public.nvo_cms_entries where kind=p_kind and slug=p_slug for update;
 select coalesce(max(version),0) into v from public.nvo_cms_revisions where entry_id=e.id;
 if v<>p_expected then raise exception 'version conflict' using errcode='40001'; end if;
 if exists(select 1 from public.nvo_cms_revisions where entry_id=e.id and version=v and status='review') then raise exception 'review pending'; end if;
 insert into public.nvo_cms_revisions(entry_id,version,payload,created_by) values(e.id,v+1,p_payload,p_actor) returning * into r;
 insert into public.nvo_cms_audit(actor,action,target) values(p_actor,'save',r.id);
 return r;
end $$;
create function public.nvo_cms_review(p_actor uuid,p_revision uuid,p_action text)
returns public.nvo_cms_revisions language plpgsql security invoker set search_path='' as $$
declare r public.nvo_cms_revisions; k text; role_name text;
begin
 select role into role_name from public.nvo_cms_members where user_id=p_actor and active;
 if role_name is null then raise exception 'forbidden' using errcode='42501'; end if;
 select * into r from public.nvo_cms_revisions where id=p_revision;
 if not found then raise exception 'not found'; end if;
 select kind into k from public.nvo_cms_entries where id=r.entry_id for update;
 select * into r from public.nvo_cms_revisions where id=p_revision for update;
 if not exists(select 1 from public.nvo_cms_revisions where entry_id=r.entry_id and version>r.version) then
  if p_action='submit' and r.status='draft' and (r.created_by=p_actor or role_name in ('reviewer','admin')) then
   update public.nvo_cms_revisions set status='review' where id=r.id returning * into r;
  elsif p_action in ('approve','reject') and r.status='review' and role_name in ('reviewer','admin') and (k not in ('legal','company') or (role_name='admin' and r.created_by<>p_actor)) then
   update public.nvo_cms_revisions set status=case when p_action='approve' then 'approved' else 'rejected' end,reviewed_by=p_actor,reviewed_at=now() where id=r.id returning * into r;
  else raise exception 'forbidden transition' using errcode='42501'; end if;
 else raise exception 'outdated revision' using errcode='40001'; end if;
 insert into public.nvo_cms_audit(actor,action,target) values(p_actor,p_action,r.id);
 return r;
end $$;
revoke all on function public.nvo_cms_save(uuid,text,text,jsonb,integer) from public,anon,authenticated;
revoke all on function public.nvo_cms_review(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.nvo_cms_save(uuid,text,text,jsonb,integer) to service_role;
grant execute on function public.nvo_cms_review(uuid,uuid,text) to service_role;
commit;
