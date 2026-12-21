-- Temporary exercise uploads, never part of any production release.
begin;
create table public.nvo_cms_test_media (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 storage_path text not null unique,
 bytes integer not null check(bytes between 1 and 4194304),
 name text not null check(length(name) between 1 and 100),
 created_at timestamptz not null default now()
);
create index nvo_cms_test_media_user_idx on public.nvo_cms_test_media(user_id);
alter table public.nvo_cms_test_media enable row level security;
revoke all on public.nvo_cms_test_media from public,anon,authenticated;
grant select,insert,delete on public.nvo_cms_test_media to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('nvo-cms-test-media','nvo-cms-test-media',false,4194304,array['image/webp']);
create policy nvo_cms_test_media_deny on storage.objects as restrictive for all to anon,authenticated using(bucket_id<>'nvo-cms-test-media') with check(bucket_id<>'nvo-cms-test-media');
commit;
