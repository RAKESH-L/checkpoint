-- Server-only metadata read for the authenticated, entitlement-checked library route.
-- BYPASSRLS does not bypass PostgreSQL column/table privileges.
-- No browser-role grants, Storage changes, or data changes.
begin;
grant select (slug, pdf_path) on public.notes to service_role;
commit;
