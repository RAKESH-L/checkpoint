-- Run after 001_marketplace.sql. Private PDFs; public sample images only.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('notes-pdfs','notes-pdfs',false,26214400,array['application/pdf']),
('note-covers','note-covers',true,5242880,array['image/jpeg','image/png','image/webp']),
('note-previews','note-previews',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
-- Restrictive fences keep unrelated broad storage policies from opening these buckets.
create policy checkpoint_storage_select_fence on storage.objects as restrictive for select to anon,authenticated
using(bucket_id not in ('notes-pdfs','note-covers','note-previews') or public.is_admin()
or (bucket_id in ('note-covers','note-previews')));
create policy checkpoint_storage_insert_fence on storage.objects as restrictive for insert to anon,authenticated
with check(bucket_id not in ('notes-pdfs','note-covers','note-previews') or
(public.is_admin() and (storage.foldername(name))[1]=(select auth.uid())::text));
create policy checkpoint_storage_update_fence on storage.objects as restrictive for update to anon,authenticated
using(bucket_id not in ('notes-pdfs','note-covers','note-previews') or public.is_admin())
with check(bucket_id not in ('notes-pdfs','note-covers','note-previews') or
(public.is_admin() and (storage.foldername(name))[1]=(select auth.uid())::text));
create policy checkpoint_storage_delete_fence on storage.objects as restrictive for delete to anon,authenticated
using(bucket_id not in ('notes-pdfs','note-covers','note-previews') or public.is_admin());
create policy checkpoint_storage_admin on storage.objects for all to authenticated
using(bucket_id in ('notes-pdfs','note-covers','note-previews') and public.is_admin())
with check(bucket_id in ('notes-pdfs','note-covers','note-previews') and public.is_admin() and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy checkpoint_samples_read on storage.objects for select to anon,authenticated
using(bucket_id in ('note-covers','note-previews'));
commit;
