-- Only the isolated demo table; production already enforces idle and absolute limits.
begin;
alter table public.nvo_cms_test_sessions add column if not exists last_seen timestamptz not null default now();
commit;
