-- Private, immutable chunks, only accessible to the trusted release runner.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('nvo-cms-release-artifacts','nvo-cms-release-artifacts',false,4194304,array['application/octet-stream']);
create policy nvo_cms_release_artifacts_deny on storage.objects as restrictive for all to anon,authenticated
using (bucket_id <> 'nvo-cms-release-artifacts') with check (bucket_id <> 'nvo-cms-release-artifacts');
alter table public.nvo_cms_releases add column artifact_parts jsonb check(artifact_parts is null or (jsonb_typeof(artifact_parts)='array' and jsonb_array_length(artifact_parts) between 1 and 64));
alter table public.nvo_cms_releases add column runner_id text check(runner_id is null or runner_id ~ '^[0-9]{1,30}$');
alter table public.nvo_cms_releases add column runner_started_at timestamptz;
create table public.nvo_cms_live_release (singleton boolean primary key default true check(singleton), release_id uuid not null references public.nvo_cms_releases(id), activated_at timestamptz not null default now());
alter table public.nvo_cms_live_release enable row level security;
revoke all on public.nvo_cms_live_release from public,anon,authenticated;
grant select,insert,update on public.nvo_cms_live_release to service_role;
create function public.nvo_cms_record_deployment(p_release uuid,p_runner text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(784231);
 update public.nvo_cms_releases set state='deployed',deployed_at=now() where id=p_release and state='activating' and runner_id=p_runner and artifact_parts is not null;
 if not found then return false; end if;
 insert into public.nvo_cms_live_release(singleton,release_id,activated_at) values(true,p_release,now()) on conflict(singleton) do update set release_id=excluded.release_id,activated_at=excluded.activated_at;
 insert into public.nvo_cms_audit(action,target) values('deployment_confirmed',p_release);
 return true;
end $$;
revoke all on function public.nvo_cms_record_deployment(uuid,text) from public,anon,authenticated;
grant execute on function public.nvo_cms_record_deployment(uuid,text) to service_role;
create function public.nvo_cms_artifact_exists(p_parts jsonb) returns boolean language sql security invoker set search_path='' as $$
 select jsonb_typeof(p_parts)='array' and jsonb_array_length(p_parts) between 1 and 64
 and not exists(select 1 from jsonb_array_elements_text(p_parts) part where part !~ '^[a-f0-9]{64}$' or not exists(select 1 from storage.objects where bucket_id='nvo-cms-release-artifacts' and name='sha256/'||part));
$$;
revoke all on function public.nvo_cms_artifact_exists(jsonb) from public,anon,authenticated;
grant execute on function public.nvo_cms_artifact_exists(jsonb) to service_role;
commit;
