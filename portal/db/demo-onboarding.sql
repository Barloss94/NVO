-- NVO isolated onboarding proof. Apply only to the demo environment.
-- All RPCs use invoker rights and are callable only by the server service role.
begin;

create table public.nvo_portal_demo_onboardings (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  name text not null check (length(btrim(name)) between 1 and 100),
  role text not null check (role in ('verkeersregelaar','coordinator','planner','management','brl','overig')),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.nvo_portal_demo_onboarding_files (
  id uuid primary key,
  dossier_id uuid not null,
  user_id uuid not null,
  foreign key (dossier_id,user_id) references public.nvo_portal_demo_onboardings(id,user_id),
  name text not null check (length(name) between 1 and 120),
  category text not null check (category in ('contract','aanstelpas','certificaat','rijbewijs','opleiding','overig')),
  bytes integer not null check (bytes between 1 and 26214400),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  scan_status text not null default 'uploading' check (scan_status in ('uploading','upload_error','waiting','scanning','clean','blocked','error')),
  attempts integer not null default 0 check (attempts between 0 and 5),
  next_attempt_at timestamptz not null default now(),
  lease_token uuid,
  lease_until timestamptz,
  review_status text not null default 'pending' check (review_status in ('pending','approved','rejected')),
  reviewed_at timestamptz,
  check ((lease_token is null) = (lease_until is null)),
  check ((scan_status in ('uploading','scanning')) = (lease_token is not null)),
  check (review_status='pending' or scan_status='clean'),
  check ((review_status='pending') = (reviewed_at is null))
);
create index nvo_onboarding_by_user on public.nvo_portal_demo_onboardings(user_id,created_at desc);
create index nvo_onboarding_files_by_dossier on public.nvo_portal_demo_onboarding_files(user_id,dossier_id,created_at);
create index nvo_onboarding_queue_due on public.nvo_portal_demo_onboarding_files(next_attempt_at,created_at)
  where scan_status in ('waiting','scanning');

alter table public.nvo_portal_demo_onboardings enable row level security;
alter table public.nvo_portal_demo_onboarding_files enable row level security;
revoke all on public.nvo_portal_demo_onboardings, public.nvo_portal_demo_onboarding_files from public, anon, authenticated;
grant select,insert,update on public.nvo_portal_demo_onboardings, public.nvo_portal_demo_onboarding_files to service_role;

-- Serialize the per-user capacity check; repeated submission of the same ID is idempotent.
create function public.nvo_onboarding_create(p_user uuid,p_id uuid,p_name text,p_role text)
returns setof public.nvo_portal_demo_onboardings
language plpgsql security invoker set search_path = '' as $$
declare d public.nvo_portal_demo_onboardings;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nvo-onboarding:'||p_user::text,0));
  select * into d from public.nvo_portal_demo_onboardings where id=p_id and user_id=p_user;
  if found then
    if d.name=p_name and d.role=p_role then return next d; end if;
    return;
  end if;
  if (select count(*) from public.nvo_portal_demo_onboardings where user_id=p_user)>=10 then return; end if;
  insert into public.nvo_portal_demo_onboardings(id,user_id,name,role) values(p_id,p_user,p_name,p_role)
    on conflict(id) do nothing returning * into d;
  if found then return next d; end if;
end $$;

-- Reserve a stable file ID. A retry can only reuse the original bytes/category/name.
-- One dossier row lock makes the 20-file limit atomic.
create function public.nvo_onboarding_reserve(p_user uuid,p_dossier uuid,p_id uuid,p_name text,p_category text,p_bytes integer,p_sha text,p_lease uuid)
returns setof public.nvo_portal_demo_onboarding_files
language plpgsql security invoker set search_path = '' as $$
declare f public.nvo_portal_demo_onboarding_files;
begin
  perform 1 from public.nvo_portal_demo_onboardings where id=p_dossier and user_id=p_user for update;
  if not found then return; end if;
  select * into f from public.nvo_portal_demo_onboarding_files where id=p_id and dossier_id=p_dossier and user_id=p_user for update;
  if found then
    if f.name<>p_name or f.category<>p_category or f.bytes<>p_bytes or f.sha256<>p_sha then return; end if;
    if f.scan_status='upload_error' or (f.scan_status='uploading' and f.lease_until<=now()) then
      update public.nvo_portal_demo_onboarding_files
        set scan_status='uploading',lease_token=p_lease,lease_until=now()+interval '180 seconds'
        where id=p_id returning * into f;
    end if;
    return next f; return;
  end if;
  if (select count(*) from public.nvo_portal_demo_onboarding_files where dossier_id=p_dossier and user_id=p_user)>=20 then return; end if;
  insert into public.nvo_portal_demo_onboarding_files(id,dossier_id,user_id,name,category,bytes,sha256,lease_token,lease_until)
    values(p_id,p_dossier,p_user,p_name,p_category,p_bytes,p_sha,p_lease,now()+interval '180 seconds')
    on conflict(id) do nothing returning * into f;
  if found then return next f; end if;
end $$;

create function public.nvo_onboarding_uploaded(p_user uuid,p_id uuid,p_lease uuid,p_ok boolean)
returns setof public.nvo_portal_demo_onboarding_files
language sql security invoker set search_path = '' as $$
  update public.nvo_portal_demo_onboarding_files
  set scan_status=case when p_ok then 'waiting' else 'upload_error' end,
      next_attempt_at=now(), lease_token=null, lease_until=null
  where user_id=p_user and id=p_id and scan_status='uploading' and lease_token=p_lease and lease_until>now()
  returning *;
$$;

-- One global in-flight scan, irrespective of how many users or cron invocations run.
-- A stale worker cannot complete a newer lease. Expired attempts are retryable.
create function public.nvo_onboarding_claim(p_lease uuid)
returns setof public.nvo_portal_demo_onboarding_files
language plpgsql security invoker set search_path = '' as $$
declare f public.nvo_portal_demo_onboarding_files;
begin
  if not pg_catalog.pg_try_advisory_xact_lock(61718374::bigint) then return; end if;
  update public.nvo_portal_demo_onboarding_files set scan_status='upload_error',lease_token=null,lease_until=null
    where scan_status='uploading' and lease_until<=now();
  update public.nvo_portal_demo_onboarding_files set scan_status='error',lease_token=null,lease_until=null
    where scan_status='scanning' and lease_until<=now() and attempts>=5;
  if exists(select 1 from public.nvo_portal_demo_onboarding_files where scan_status='scanning' and lease_until>now()) then return; end if;
  select * into f from public.nvo_portal_demo_onboarding_files
    where attempts<5 and ((scan_status='waiting' and next_attempt_at<=now()) or (scan_status='scanning' and lease_until<=now()))
    order by next_attempt_at,created_at,id limit 1 for update skip locked;
  if not found then return; end if;
  update public.nvo_portal_demo_onboarding_files
    set scan_status='scanning',attempts=attempts+1,lease_token=p_lease,lease_until=now()+interval '180 seconds'
    where id=f.id returning * into f;
  return next f;
end $$;

create function public.nvo_onboarding_finish(p_id uuid,p_lease uuid,p_result text)
returns setof public.nvo_portal_demo_onboarding_files
language sql security invoker set search_path = '' as $$
  update public.nvo_portal_demo_onboarding_files
  set scan_status=case when p_result in ('clean','blocked') then p_result when attempts>=5 then 'error' else 'waiting' end,
      next_attempt_at=now()+case attempts when 1 then interval '30 seconds' when 2 then interval '2 minutes' when 3 then interval '5 minutes' else interval '15 minutes' end,
      lease_token=null,lease_until=null
  where id=p_id and scan_status='scanning' and lease_token=p_lease and lease_until>now() and p_result in ('clean','blocked','error')
  returning *;
$$;

-- A terminal temporary scan failure can be retried without uploading the bytes again.
-- Malware detections (blocked) must never be overridden.
create function public.nvo_onboarding_retry(p_user uuid,p_dossier uuid,p_id uuid)
returns setof public.nvo_portal_demo_onboarding_files
language sql security invoker set search_path = '' as $$
  update public.nvo_portal_demo_onboarding_files set scan_status='waiting',attempts=0,next_attempt_at=now()
    where user_id=p_user and dossier_id=p_dossier and id=p_id and scan_status='error'
    returning *;
$$;

-- Review is a separate, demo-only action. No function or storage policy grants file reads or releases.
create function public.nvo_onboarding_review(p_user uuid,p_dossier uuid,p_id uuid,p_decision text)
returns setof public.nvo_portal_demo_onboarding_files
language sql security invoker set search_path = '' as $$
  update public.nvo_portal_demo_onboarding_files set review_status=p_decision,reviewed_at=now()
    where user_id=p_user and dossier_id=p_dossier and id=p_id and scan_status='clean'
    and review_status='pending' and p_decision in ('approved','rejected')
    returning *;
$$;

revoke all on function public.nvo_onboarding_create(uuid,uuid,text,text),
  public.nvo_onboarding_reserve(uuid,uuid,uuid,text,text,integer,text,uuid),
  public.nvo_onboarding_uploaded(uuid,uuid,uuid,boolean),
  public.nvo_onboarding_claim(uuid),
  public.nvo_onboarding_finish(uuid,uuid,text),
  public.nvo_onboarding_retry(uuid,uuid,uuid),
  public.nvo_onboarding_review(uuid,uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.nvo_onboarding_create(uuid,uuid,text,text),
  public.nvo_onboarding_reserve(uuid,uuid,uuid,text,text,integer,text,uuid),
  public.nvo_onboarding_uploaded(uuid,uuid,uuid,boolean),
  public.nvo_onboarding_claim(uuid),
  public.nvo_onboarding_finish(uuid,uuid,text),
  public.nvo_onboarding_retry(uuid,uuid,uuid),
  public.nvo_onboarding_review(uuid,uuid,uuid,text) to service_role;

commit;
