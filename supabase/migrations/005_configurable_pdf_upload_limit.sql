-- Run once after 001-004. Application limit defaults to 25 MB; hard maximum 100 MB.
-- No storage objects are changed/deleted, and no existing storage policies are modified.
begin;
create table public.site_settings (
 id smallint primary key default 1 check(id=1),
 pdf_upload_limit_mb integer not null default 25 check(pdf_upload_limit_mb between 1 and 100),
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id) on delete set null
);
insert into public.site_settings(id,pdf_upload_limit_mb) values(1,25);
alter table public.site_settings enable row level security;
revoke all on public.site_settings from public,anon,authenticated;
grant select on public.site_settings to authenticated;
create policy site_settings_admin_read on public.site_settings for select to authenticated using((select public.is_admin()));
-- No direct INSERT/UPDATE/DELETE grant: all application writes use the RPC so the
-- setting cannot diverge from the Storage bucket through a direct REST update.
create function public.set_pdf_upload_limit(limit_mb integer) returns integer
language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Forbidden' using errcode='42501'; end if;
 if limit_mb is null or limit_mb < 1 or limit_mb > 100 then
  raise exception 'Choose a value between 1 MB and 100 MB.' using errcode='22023';
 end if;
 -- All calls acquire the settings lock before the bucket lock. Concurrent updates
 -- serialize and cannot leave different winning values in the two records.
 update public.site_settings set pdf_upload_limit_mb=limit_mb,updated_at=clock_timestamp(),updated_by=auth.uid() where id=1;
 if not found then raise exception 'Upload settings row missing'; end if;
 update storage.buckets set file_size_limit=limit_mb::bigint*1024*1024,public=false where id='notes-pdfs';
 if not found then raise exception 'Private PDF bucket missing'; end if;
 return limit_mb;
end $$;
revoke all on function public.set_pdf_upload_limit(integer) from public,anon;
grant execute on function public.set_pdf_upload_limit(integer) to authenticated;
-- Initial setting and bucket ceiling start in sync. Existing objects remain intact.
do $$ begin
 update storage.buckets set file_size_limit=25::bigint*1024*1024,public=false where id='notes-pdfs';
 if not found then raise exception 'Run storage migration 002 before 005'; end if;
end $$;
notify pgrst, 'reload schema';
commit;
