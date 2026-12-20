begin;
alter table public.nvo_cms_releases drop constraint nvo_cms_releases_state_check;
alter table public.nvo_cms_releases add constraint nvo_cms_releases_state_check check(state in ('queued','building','failed','staged','activation_queued','activating','deployed'));
create function public.nvo_cms_request_activation(p_actor uuid,p_session text,p_release uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.nvo_cms_members m join public.nvo_cms_sessions s on s.user_id=m.user_id where m.user_id=p_actor and m.active and m.role='admin' and s.token_hash=p_session and s.method='passkey' and s.revoked_at is null and s.created_at>now()-interval '5 minutes') then raise exception 'forbidden' using errcode='42501';end if;
 perform pg_advisory_xact_lock(784231);
 if exists(select 1 from public.nvo_cms_releases where state in ('queued','building','activation_queued','activating')) then raise exception 'release pending';end if;
 update public.nvo_cms_releases set state='activation_queued' where id=p_release and state in ('staged','deployed') and artifact_digest is not null;
 if not found then raise exception 'not available';end if;
 insert into public.nvo_cms_audit(actor,action,target) values(p_actor,'activation_requested',p_release);
 return p_release;
end $$;
revoke all on function public.nvo_cms_request_activation(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.nvo_cms_request_activation(uuid,text,uuid) to service_role;
create or replace function public.nvo_cms_queue_release(p_actor uuid,p_session text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare result uuid; snap jsonb;
begin
 if not exists(select 1 from public.nvo_cms_members m join public.nvo_cms_sessions s on s.user_id=m.user_id where m.user_id=p_actor and m.active and m.role='admin' and s.token_hash=p_session and s.method='passkey' and s.revoked_at is null and s.created_at>now()-interval '5 minutes') then raise exception 'forbidden' using errcode='42501';end if;
 perform pg_advisory_xact_lock(784231);
 if exists(select 1 from public.nvo_cms_releases where state in ('queued','building','activation_queued','activating')) then raise exception 'release pending';end if;
 select jsonb_build_object('version',1,'entries',coalesce(jsonb_agg(jsonb_build_object('kind',e.kind,'slug',e.slug,'status',r.status,'payload',r.payload,'asset',case when a.id is not null then jsonb_build_object('id',a.id,'alt',a.alt_text,'cleared',a.publication_cleared) else null end) order by e.kind,e.slug),'[]'::jsonb)) into snap
 from public.nvo_cms_entries e join lateral (
 select * from public.nvo_cms_revisions where entry_id=e.id and status in ('approved','released') order by version desc limit 1
 ) r on true left join public.nvo_cms_assets a on a.id::text=r.payload->>'asset';
 if octet_length(snap::text)>10485760 then raise exception 'release exceeds limit';end if;
 insert into public.nvo_cms_releases(manifest,created_by) values(snap,p_actor) returning id into result;
 insert into public.nvo_cms_audit(actor,action,target) values(p_actor,'release_queued',result);
 return result;
end $$;
commit;
