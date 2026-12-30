-- Run only against the existing demo project after verifying global Storage limit.
-- Update the private quarantine bucket limit via the Storage settings/API separately.
begin;
alter table public.nvo_portal_demo_uploads
  drop constraint if exists nvo_portal_demo_uploads_bytes_check;
alter table public.nvo_portal_demo_uploads
  add constraint nvo_portal_demo_uploads_bytes_check check (bytes between 1 and 26214400);
commit;
