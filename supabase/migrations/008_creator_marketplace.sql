-- Phase 1 only. Review and test locally; DO NOT apply to Production from tooling.
begin;
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check(role in ('user','admin','creator'));
create table public.creator_profiles (
 user_id uuid primary key references public.profiles(id) on delete restrict,
 display_name text not null check(length(trim(display_name)) between 2 and 80),
 bio text not null check(length(trim(bio)) between 10 and 1000),
 expertise text not null check(length(trim(expertise)) between 2 and 500),
 experience text not null default '' check(length(experience)<=2000),
 status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')),
 review_reason text not null default '' check(length(review_reason)<=1000),
 approved_at timestamptz, approved_by uuid references public.profiles(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.creator_profiles enable row level security;
revoke all on public.creator_profiles from public,anon,authenticated;
grant select on public.creator_profiles to authenticated;
create policy creator_profiles_read on public.creator_profiles for select to authenticated
 using(user_id=(select auth.uid()) or (select public.is_admin()));
create function public.is_creator() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.creator_profiles c join public.profiles p on p.id=c.user_id
 where c.user_id=(select auth.uid()) and c.status='approved' and p.role='creator')
$$;
revoke all on function public.is_creator() from public;
grant execute on function public.is_creator() to anon,authenticated;

create function public.save_creator_profile(p_display_name text,p_bio text,p_expertise text,p_experience text)
returns void language plpgsql security definer set search_path='' as $$
declare c public.creator_profiles;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and role in ('user','creator')) then raise exception 'Forbidden' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,808));
 select * into c from public.creator_profiles where user_id=auth.uid() for update;
 if c.status='suspended' then raise exception 'Creator suspended' using errcode='42501'; end if;
 insert into public.creator_profiles(user_id,display_name,bio,expertise,experience)
 values(auth.uid(),trim(p_display_name),trim(p_bio),trim(p_expertise),trim(coalesce(p_experience,'')))
 on conflict(user_id) do update set display_name=excluded.display_name,bio=excluded.bio,expertise=excluded.expertise,experience=excluded.experience,
 status=case when public.creator_profiles.status='rejected' then 'pending' else public.creator_profiles.status end,
 review_reason=case when public.creator_profiles.status='rejected' then '' else public.creator_profiles.review_reason end,updated_at=now();
end $$;
alter table public.notes add column creator_id uuid references public.creator_profiles(user_id) on delete restrict,
 add column moderation_status text not null default 'admin_managed',
 add column rejection_reason text not null default '' check(length(rejection_reason)<=1000),
 add column reviewed_at timestamptz, add column reviewed_by uuid references public.profiles(id),
 add constraint notes_creator_moderation_valid check(
 (creator_id is null and moderation_status='admin_managed') or
 (creator_id is not null and moderation_status in ('pending_review','approved','rejected'))),
 add constraint notes_creator_publication_valid check(creator_id is null or not published or (moderation_status='approved' and pdf_path is not null));
create index notes_creator_review on public.notes(creator_id,moderation_status,created_at desc);
-- Only safe ownership/moderation columns are added. pdf_path remains inaccessible via REST.
grant select(creator_id,moderation_status) on public.notes to authenticated;
create policy notes_creator_read on public.notes for select to authenticated
 using(creator_id=(select auth.uid()) and (select public.is_creator()));
create policy previews_creator_read on public.note_previews for select to authenticated
 using((select public.is_creator()) and exists(select 1 from public.notes n where n.slug=note_slug and n.creator_id=(select auth.uid())));

create function public.review_creator(p_user uuid,p_status text,p_reason text default '') returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 if p_status is null or p_status not in ('approved','rejected','suspended') then raise exception 'Invalid status' using errcode='23514'; end if;
 perform 1 from public.creator_profiles where user_id=p_user for update;
 if not found or exists(select 1 from public.profiles where id=p_user and role='admin') then raise exception 'Invalid creator'; end if;
 update public.creator_profiles set status=p_status,review_reason=coalesce(p_reason,''),
 approved_at=case when p_status='approved' then now() else approved_at end,
 approved_by=case when p_status='approved' then auth.uid() else approved_by end,updated_at=now() where user_id=p_user;
 update public.profiles set role=case when p_status='approved' then 'creator' else 'user' end where id=p_user;
 -- Reinstatement never silently republishes notes. Paid entitlements are retained.
 if p_status<>'approved' then update public.notes set published=false where creator_id=p_user; end if;
end $$;

create function public.guard_creator_note() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.creator_id is distinct from old.creator_id then raise exception 'Creator ownership is immutable' using errcode='23514'; end if;
 if new.creator_id is not null and new.published and not exists(select 1 from public.creator_profiles where user_id=new.creator_id and status='approved') then raise exception 'Creator not approved' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function public.guard_creator_note() from public;
create trigger checkpoint_creator_note before insert or update on public.notes for each row execute function public.guard_creator_note();

create function public.get_creator_note(p_id text) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.is_creator() then raise exception 'Creator required' using errcode='42501'; end if;
 select to_jsonb(n)||jsonb_build_object('category',(select to_jsonb(c) from public.categories c where c.id=n.category_id),
 'previews',coalesce((select jsonb_agg(to_jsonb(p) order by p.position) from public.note_previews p where p.note_slug=n.slug),'[]'::jsonb))
 into result from public.notes n where n.id::text=p_id and n.creator_id=auth.uid();
 return result;
end $$;
create function public.creator_upload_limit() returns integer language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_creator() then raise exception 'Creator required' using errcode='42501'; end if;
 return (select pdf_upload_limit_mb from public.site_settings where id=1);
end $$;
-- Author projection exposes no application details, auth IDs, or private profile fields.
create function public.public_note_creators(p_slugs text[]) returns table(note_slug text,display_name text)
language sql stable security definer set search_path='' as $$
 select n.slug,c.display_name from public.notes n join public.creator_profiles c on c.user_id=n.creator_id
 where n.published and n.moderation_status='approved' and c.status='approved' and n.slug=any(p_slugs[1:100])
$$;
revoke all on function public.public_note_creators(text[]) from public;
grant execute on function public.public_note_creators(text[]) to anon,authenticated;

-- Verify references independently of server actions; direct RPC calls cannot forge assets.
create function public.check_creator_asset(p_bucket text,p_path text) returns void language plpgsql security definer set search_path='' as $$
declare obj jsonb; max_bytes bigint;
begin
 if p_path is null or p_path !~ ('^'||auth.uid()::text||'/[0-9a-f-]{36}(-locked)?\.(pdf|jpg|png|webp)$') then raise exception 'Invalid asset owner' using errcode='23514'; end if;
 select to_jsonb(o)->'metadata' into obj from storage.objects o where o.bucket_id=p_bucket and o.name=p_path for share;
 max_bytes=case when p_bucket='notes-pdfs' then (select pdf_upload_limit_mb::bigint*1024*1024 from public.site_settings where id=1) else 5242880 end;
 if obj is null or (obj->>'size') is null or (obj->>'size')::bigint not between 1 and max_bytes
 or coalesce(obj->>'mimetype','')<>all(case when p_bucket='notes-pdfs' then array['application/pdf'] else array['image/jpeg','image/png','image/webp'] end)
 then raise exception 'Invalid asset metadata' using errcode='23514'; end if;
end $$;
revoke all on function public.check_creator_asset(text,text) from public,anon,authenticated;
create function public.save_creator_note(p_id text,p_note jsonb,p_previews jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare saved_id text; saved_slug text; begin
-- Lock creator status before note/assets, serializing suspension against submissions.
perform 1 from public.creator_profiles where user_id=auth.uid() for update;
if not public.is_creator() then raise exception 'Creator required' using errcode='42501'; end if;
if p_id is not null then
 perform 1 from public.notes where id::text=p_id and creator_id=auth.uid() and moderation_status in ('pending_review','rejected') for update;
 if not found then raise exception 'Note is not editable' using errcode='42501'; end if;
 if exists(select 1 from public.orders o join public.notes n on n.slug=o.note_slug where n.id::text=p_id) then raise exception 'Notes with orders require admin assistance' using errcode='42501'; end if;
end if;
if nullif(p_note->>'pdf_path','') is null then raise exception 'PDF required' using errcode='23514'; end if;
perform public.check_creator_asset('notes-pdfs',p_note->>'pdf_path');
if nullif(p_note->>'cover_path','') is not null then perform public.check_creator_asset('note-covers',p_note->>'cover_path'); end if;
perform public.check_creator_asset('note-previews',v->>'storage_path') from jsonb_array_elements(p_previews) v;
if exists(select 1 from jsonb_array_elements(p_previews) v where v->>'preview_type'='locked' and v->>'storage_path' not like '%-locked.webp') then raise exception 'Invalid locked preview' using errcode='23514'; end if;
if p_note->>'cover_source'='generated' and (p_note->>'public_preview_page_count')::integer=0 and p_note->>'cover_path' not like '%-locked.webp' then raise exception 'Cover must be obscured' using errcode='23514'; end if;
if jsonb_typeof(p_previews) <> 'array' or jsonb_array_length(p_previews) > 100 then
 raise exception 'Invalid previews' using errcode='23514'; end if;
if jsonb_array_length(p_previews) <> (p_note->>'public_preview_page_count')::integer + (p_note->>'locked_preview_page_count')::integer then
 raise exception 'Preview counts do not match' using errcode='23514'; end if;
if exists(select 1 from jsonb_array_elements(p_previews) with ordinality as x(value,ord)
 where (value->>'page_number')::integer is distinct from ord::integer
 or value->>'preview_type' is distinct from case when ord <= (p_note->>'public_preview_page_count')::integer then 'public' else 'locked' end
 or nullif(value->>'storage_path','') is null) then
 raise exception 'Invalid preview sequence' using errcode='23514'; end if;
if p_id is null then
insert into public.notes(creator_id,moderation_status,title,slug,short_description,description,category_id,price,original_price,discounted_price,public_preview_page_count,locked_preview_page_count,cover_source,page_count,difficulty,experience_level,topics,pdf_path,cover_path,published,featured,popular)
values(auth.uid(),'pending_review',p_note->>'title',p_note->>'slug',p_note->>'short_description',p_note->>'description',(p_note->>'category_id')::uuid,
(p_note->>'discounted_price')::numeric,(p_note->>'original_price')::numeric,(p_note->>'discounted_price')::numeric,(p_note->>'public_preview_page_count')::integer,(p_note->>'locked_preview_page_count')::integer,p_note->>'cover_source',(p_note->>'page_count')::integer,p_note->>'difficulty',p_note->>'experience_level',
array(select jsonb_array_elements_text(p_note->'topics')),p_note->>'pdf_path',p_note->>'cover_path',
false,false,false)
returning id::text,slug into saved_id,saved_slug;
else
update public.notes set title=p_note->>'title',slug=p_note->>'slug',short_description=p_note->>'short_description',
description=p_note->>'description',category_id=(p_note->>'category_id')::uuid,price=(p_note->>'discounted_price')::numeric,original_price=(p_note->>'original_price')::numeric,discounted_price=(p_note->>'discounted_price')::numeric,public_preview_page_count=(p_note->>'public_preview_page_count')::integer,locked_preview_page_count=(p_note->>'locked_preview_page_count')::integer,cover_source=p_note->>'cover_source',
page_count=(p_note->>'page_count')::integer,difficulty=p_note->>'difficulty',experience_level=p_note->>'experience_level',
topics=array(select jsonb_array_elements_text(p_note->'topics')),pdf_path=p_note->>'pdf_path',cover_path=p_note->>'cover_path',
published=false,featured=false,popular=false,moderation_status='pending_review',rejection_reason='',reviewed_at=null,reviewed_by=null
where id::text=p_id and creator_id=auth.uid() returning id::text,slug into saved_id,saved_slug;
if saved_id is null then raise exception 'Note not found'; end if;
end if;
delete from public.note_previews where note_slug=saved_slug;
insert into public.note_previews(note_slug,storage_path,position,page_number,preview_type)
select saved_slug,value->>'storage_path',ordinality-1,(value->>'page_number')::integer,value->>'preview_type' from jsonb_array_elements(p_previews) with ordinality;
return saved_id;
end $$;

create function public.review_creator_note(p_id text,p_status text,p_reason text default '') returns void
language plpgsql security definer set search_path='' as $$
declare owner_id uuid; n public.notes;
begin
 if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 if p_status is null or p_status not in ('approved','rejected') then raise exception 'Invalid moderation status' using errcode='23514'; end if;
 select creator_id into owner_id from public.notes where id::text=p_id;
 perform 1 from public.creator_profiles where user_id=owner_id for update;
 select * into n from public.notes where id::text=p_id for update;
 if n.creator_id is null or not found then raise exception 'Creator note not found'; end if;
 if p_status='approved' and (n.pdf_path is null or not exists(select 1 from public.creator_profiles where user_id=n.creator_id and status='approved')) then raise exception 'Creator and PDF must be approved'; end if;
 update public.notes set moderation_status=p_status,published=(p_status='approved'),rejection_reason=coalesce(p_reason,''),reviewed_at=now(),reviewed_by=auth.uid() where id=n.id;
end $$;

-- Referenced objects are immutable for creators, preventing post-review swaps/deletes.
create function public.creator_asset_unused(p_bucket text,p_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select public.is_creator() and (storage.foldername(p_name))[1]=auth.uid()::text and not exists(select 1 from public.notes where (p_bucket='notes-pdfs' and pdf_path=p_name) or (p_bucket='note-covers' and cover_path=p_name))
 and not exists(select 1 from public.note_previews where p_bucket='note-previews' and storage_path=p_name)
$$;
revoke all on function public.creator_asset_unused(text,text) from public;
grant execute on function public.creator_asset_unused(text,text) to authenticated;
drop policy checkpoint_storage_select_fence on storage.objects;
create policy checkpoint_storage_select_fence on storage.objects as restrictive for select to anon,authenticated
using(bucket_id not in ('notes-pdfs','note-covers','note-previews') or public.is_admin() or bucket_id in ('note-covers','note-previews') or (public.is_creator() and (storage.foldername(name))[1]=auth.uid()::text));
drop policy checkpoint_storage_insert_fence on storage.objects;
create policy checkpoint_storage_insert_fence on storage.objects as restrictive for insert to anon,authenticated
with check(bucket_id not in ('notes-pdfs','note-covers','note-previews') or ((public.is_admin() or public.is_creator()) and (storage.foldername(name))[1]=auth.uid()::text));
drop policy checkpoint_storage_update_fence on storage.objects;
create policy checkpoint_storage_update_fence on storage.objects as restrictive for update to anon,authenticated
using(bucket_id not in ('notes-pdfs','note-covers','note-previews') or public.is_admin())
with check(bucket_id not in ('notes-pdfs','note-covers','note-previews') or (public.is_admin() and (storage.foldername(name))[1]=auth.uid()::text));
drop policy checkpoint_storage_delete_fence on storage.objects;
create policy checkpoint_storage_delete_fence on storage.objects as restrictive for delete to anon,authenticated
using(bucket_id not in ('notes-pdfs','note-covers','note-previews') or public.is_admin() or (public.is_creator() and (storage.foldername(name))[1]=auth.uid()::text and public.creator_asset_unused(bucket_id,name)));
create policy checkpoint_creator_assets_read on storage.objects for select to authenticated
using(bucket_id in ('notes-pdfs','note-covers','note-previews') and public.is_creator() and (storage.foldername(name))[1]=auth.uid()::text);
create policy checkpoint_creator_assets_insert on storage.objects for insert to authenticated
with check(bucket_id in ('notes-pdfs','note-covers','note-previews') and public.is_creator() and (storage.foldername(name))[1]=auth.uid()::text);
create policy checkpoint_creator_assets_delete on storage.objects for delete to authenticated
using(bucket_id in ('notes-pdfs','note-covers','note-previews') and public.is_creator() and (storage.foldername(name))[1]=auth.uid()::text and public.creator_asset_unused(bucket_id,name));
revoke all on function public.save_creator_profile(text,text,text,text),public.review_creator(uuid,text,text),public.get_creator_note(text),public.creator_upload_limit(),public.save_creator_note(text,jsonb,jsonb),public.review_creator_note(text,text,text) from public,anon;
grant execute on function public.save_creator_profile(text,text,text,text),public.review_creator(uuid,text,text),public.get_creator_note(text),public.creator_upload_limit(),public.save_creator_note(text,jsonb,jsonb),public.review_creator_note(text,text,text) to authenticated;
create function public.guard_creator_storage_mutation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and old.bucket_id in ('notes-pdfs','note-covers','note-previews') and not public.is_admin() then
  perform 1 from public.creator_profiles where user_id=auth.uid() for update;
  if not public.is_creator() or (storage.foldername(old.name))[1] is distinct from auth.uid()::text or tg_op='UPDATE' then raise exception 'Forbidden asset mutation' using errcode='42501'; end if;
  if exists(select 1 from public.notes where pdf_path=old.name or cover_path=old.name)
   or exists(select 1 from public.note_previews where storage_path=old.name) then raise exception 'Referenced asset cannot be removed' using errcode='42501'; end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function public.guard_creator_storage_mutation() from public;
create trigger checkpoint_creator_storage_mutation before update or delete on storage.objects for each row execute function public.guard_creator_storage_mutation();
notify pgrst, 'reload schema';
commit;
