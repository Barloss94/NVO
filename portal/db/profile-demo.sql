-- B02 test profile and emergency audit; intentionally inaccessible to browser roles.
create table if not exists public.nvo_portal_demo_profile (
 user_id uuid primary key references auth.users(id) on delete cascade,
 version integer not null check (version >= 1),
 state jsonb not null check (jsonb_typeof(state)='object' and octet_length(state::text)<=1500000),
 updated_at timestamptz not null default now()
);
alter table public.nvo_portal_demo_profile enable row level security;
revoke all on public.nvo_portal_demo_profile from public,anon,authenticated,service_role;
grant select,insert,update on public.nvo_portal_demo_profile to service_role;
-- Atomic profile/audit commit. A coordination decision must still match the
-- exact roster version at commit time. No phone number ever enters the roster.
create or replace function public.nvo_portal_demo_profile_cas(p_user_id uuid,p_version integer,p_plan_version integer,p_state jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare current_plan integer; changed integer;
begin
 if p_plan_version is not null then
  select version into current_plan from public.nvo_portal_demo_planning where user_id=p_user_id for share;
  if current_plan is distinct from p_plan_version then return false; end if;
 end if;
 if p_version=0 then
  insert into public.nvo_portal_demo_profile(user_id,version,state) values(p_user_id,1,p_state)
   on conflict(user_id) do nothing;
 else
  update public.nvo_portal_demo_profile set version=version+1,state=p_state,updated_at=now()
   where user_id=p_user_id and version=p_version;
 end if;
 get diagnostics changed = row_count;
 return changed=1;
end;
$$;
revoke all on function public.nvo_portal_demo_profile_cas(uuid,integer,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.nvo_portal_demo_profile_cas(uuid,integer,integer,jsonb) to service_role;
-- Rollback: disable B02 or restore prior Edge bundle; keep isolated audit data.
