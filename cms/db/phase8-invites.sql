begin;
create table public.nvo_cms_invites (
 token_hash text primary key check(token_hash ~ '^[0-9a-f]{64}$'),
 email text not null unique check(length(email) between 3 and 254),
 role text not null check(role in ('editor','reviewer')),
 invited_by uuid not null references public.nvo_cms_members(user_id),
 expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
alter table public.nvo_cms_invites enable row level security;
revoke all on public.nvo_cms_invites from public,anon,authenticated;
grant select,insert,update,delete on public.nvo_cms_invites to service_role;
alter table public.nvo_cms_members add column display_email text;
create function public.nvo_cms_disable_member(p_actor uuid,p_session text,p_target uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_actor=p_target or not exists(select 1 from public.nvo_cms_members m join public.nvo_cms_sessions s on s.user_id=m.user_id where m.user_id=p_actor and m.active and m.role='admin' and s.token_hash=p_session and s.method='passkey' and s.revoked_at is null and s.created_at>now()-interval '5 minutes') then raise exception 'forbidden' using errcode='42501';end if;
 update public.nvo_cms_members set active=false,enroll_until=null where user_id=p_target and role in ('editor','reviewer') and active;
 if not found then raise exception 'not available';end if;
 update public.nvo_cms_sessions set revoked_at=now() where user_id=p_target and revoked_at is null;
 delete from public.nvo_cms_challenges where user_id=p_target;
 insert into public.nvo_cms_audit(actor,action,target) values(p_actor,'member_disabled',p_target);
end $$;
revoke all on function public.nvo_cms_disable_member(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.nvo_cms_disable_member(uuid,text,uuid) to service_role;
commit;
