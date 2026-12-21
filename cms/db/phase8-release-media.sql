-- Prepared media never shares the public delivery bucket.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
 ('nvo-cms-release-media','nvo-cms-release-media',false,4194304,array['image/webp']),
 ('nvo-cms-public-media','nvo-cms-public-media',true,4194304,array['image/webp']);
-- Public download URLs deliberately bypass object RLS only for the public bucket.
-- No browser role can list, upload, update, move or delete either bucket.
create policy nvo_cms_release_media_deny on storage.objects as restrictive for all to anon,authenticated
using (bucket_id not in ('nvo-cms-release-media','nvo-cms-public-media'))
with check (bucket_id not in ('nvo-cms-release-media','nvo-cms-public-media'));
commit;
