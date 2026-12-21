-- Separate, deliberately public demonstration content. Never grants production access.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('nvo-site-media','nvo-site-media',true,12582912,array['image/webp','video/mp4']),('nvo-demo-public-media','nvo-demo-public-media',true,4194304,array['image/webp']);
create policy nvo_demo_public_media_deny on storage.objects as restrictive for all to anon,authenticated
using (bucket_id not in ('nvo-site-media','nvo-demo-public-media')) with check (bucket_id not in ('nvo-site-media','nvo-demo-public-media'));
create table public.nvo_cms_demo_releases (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(), snapshot jsonb not null check(jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=524288),
 entry_count int not null check(entry_count between 0 and 600)
);
create table public.nvo_cms_demo_live (
 singleton boolean primary key default true check(singleton), release_id uuid not null references public.nvo_cms_demo_releases(id) on delete cascade,
 updated_at timestamptz not null default now()
);
alter table public.nvo_cms_demo_releases enable row level security;
alter table public.nvo_cms_demo_live enable row level security;
revoke all on public.nvo_cms_demo_live,public.nvo_cms_demo_releases from public,anon,authenticated;
grant select,insert,update,delete on public.nvo_cms_demo_live,public.nvo_cms_demo_releases to service_role;
create function public.nvo_cms_demo_activate(p_user uuid,p_release uuid,p_version int default null) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(784232);
 if exists(select 1 from public.nvo_cms_members where user_id=p_user) then return false; end if;
 if p_version is not null and not exists(select 1 from public.nvo_cms_test_workspaces where user_id=p_user and version=p_version for update) then return false; end if;
 if not exists(select 1 from public.nvo_cms_demo_releases where id=p_release and user_id=p_user) then return false; end if;
 insert into public.nvo_cms_demo_live(singleton,release_id,updated_at) values(true,p_release,now()) on conflict(singleton) do update set release_id=excluded.release_id,updated_at=excluded.updated_at;
 return true;
end $$;
revoke all on function public.nvo_cms_demo_activate(uuid,uuid,int) from public,anon,authenticated;
grant execute on function public.nvo_cms_demo_activate(uuid,uuid,int) to service_role;
commit;
