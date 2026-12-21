begin;
create function public.nvo_cms_set_media_clearance(p_actor uuid,p_asset uuid,p_alt text,p_cleared boolean) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(784231);
 if not exists(select 1 from public.nvo_cms_members where user_id=p_actor and active) then return false; end if;
 -- A release's media permissions cannot change mid-deployment.
 if exists(select 1 from public.nvo_cms_releases where state in ('activation_queued','activating')) then raise exception 'activation in progress'; end if;
 update public.nvo_cms_assets set alt_text=p_alt,publication_cleared=p_cleared where id=p_asset;
 if not found then return false; end if;
 insert into public.nvo_cms_audit(actor,action,target) values(p_actor,'media_describe',p_asset);
 return true;
end $$;
revoke all on function public.nvo_cms_set_media_clearance(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.nvo_cms_set_media_clearance(uuid,uuid,text,boolean) to service_role;
commit;
