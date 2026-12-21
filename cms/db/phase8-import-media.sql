begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('nvo-cms-import-media','nvo-cms-import-media',false,26214400,array['image/jpeg','image/png','video/mp4'])
on conflict(id) do nothing;
create policy nvo_cms_import_media_deny on storage.objects as restrictive for all to anon,authenticated using (bucket_id <> 'nvo-cms-import-media') with check (bucket_id <> 'nvo-cms-import-media');
commit;
-- Original source media imported out of band after SHA-256 verification; no release clearance.
