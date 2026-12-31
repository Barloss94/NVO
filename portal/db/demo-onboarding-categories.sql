-- Additive document taxonomy: preserve all existing categories and rows.
-- Existing pass rows without recorded sides must never be guessed or relabeled.
begin;
alter table public.nvo_portal_demo_onboarding_files
  drop constraint nvo_portal_demo_onboarding_files_category_check,
  add constraint nvo_portal_demo_onboarding_files_category_check check (category in (
   'contract','aanstelpas','certificaat','rijbewijs','opleiding','overig',
   'aanstelpas_voor','aanstelpas_achter','aanstelpas_beide',
   'rijbewijs_voor','rijbewijs_achter','rijbewijs_beide','vca_certificaat','brl_kwalificatie'
  ));
commit;
