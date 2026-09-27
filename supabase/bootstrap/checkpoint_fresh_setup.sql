-- CHECKPOINT FRESH PROJECT BOOTSTRAP
-- USE ONLY ON A BRAND-NEW EMPTY SUPABASE PROJECT.
-- DO NOT RUN ON PRODUCTION OR AN EXISTING CHECKPOINT DATABASE.
--
-- Usage:
-- 1. Create a brand-new Supabase project.
-- 2. Open SQL Editor (use the privileged postgres role).
-- 3. Paste/run this entire file once, stopping on any error.
-- 4. Do not rerun it.
-- 5. Do not use it on Production.
-- 6. After success, configure Auth/SMTP/environment variables separately.
--
-- Convenience installer only. Canonical migrations remain 001 through 008
-- in supabase/migrations; their contents below are preserved verbatim.
-- No outer transaction: each source migration has its own BEGIN/COMMIT.
-- Earlier sections may remain committed if a later section fails.
-- Do not retry a partial installation on the same database.
-- Run the entire file as one request, without concurrent setup or signups.
-- The guard detects existing objects/users, not a project's identity or name.
--
-- =========================================================
-- PREFLIGHT
-- =========================================================
do $checkpoint_preflight$
begin
  if exists (
    select 1 from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname in (
      'notes', 'profiles', 'categories', 'note_previews', 'feedback',
      'site_settings', 'orders', 'payments', 'purchases', 'payment_events',
      'creator_profiles'
    )
  ) or exists (
    select 1 from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'is_admin', 'create_user_profile', 'set_note_search_text',
      'set_note_updated_at', 'save_marketplace_note', 'submit_feedback',
      'sync_note_price', 'get_admin_note', 'set_pdf_upload_limit',
      'reserve_payment_order', 'record_verified_payment', 'claim_payment_check',
      'my_payment_library', 'payment_admin_report', 'payment_customers',
      'is_creator', 'save_creator_profile', 'review_creator', 'guard_creator_note',
      'get_creator_note', 'creator_upload_limit', 'public_note_creators',
      'check_creator_asset', 'save_creator_note', 'review_creator_note',
      'creator_asset_unused', 'guard_creator_storage_mutation'
    )
  ) or exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'storage' and policyname like 'checkpoint\_%' escape '\'
  ) or exists (
    select 1 from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('auth', 'storage')
      and t.tgname like 'checkpoint\_%' escape '\'
  ) then
    raise exception 'Checkpoint bootstrap aborted: database is not empty.';
  end if;

  -- Supabase supplies these schemas/tables. Do not create substitutes here.
  if to_regclass('auth.users') is null
     or to_regclass('storage.buckets') is null
     or to_regclass('storage.objects') is null then
    raise exception 'Checkpoint bootstrap aborted: required Supabase Auth/Storage tables are missing.';
  end if;
  -- Require a role that can see every auth.users row, avoiding an RLS-filtered
  -- empty result. SQL Editor's privileged postgres role supports this check.
  if not exists (
    select 1 from pg_catalog.pg_roles
    where rolname = current_user and (rolsuper or rolbypassrls)
  ) or not has_table_privilege(current_user, 'auth.users', 'SELECT') then
    raise exception 'Checkpoint bootstrap aborted: use a privileged SQL Editor role that can inspect all auth.users rows.';
  end if;
  if exists (select 1 from auth.users) or exists (
    select 1 from storage.buckets
    where id in ('notes-pdfs', 'note-covers', 'note-previews')
  ) or exists (
    select 1 from storage.objects
    where bucket_id in ('notes-pdfs', 'note-covers', 'note-previews')
  ) then
    raise exception 'Checkpoint bootstrap aborted: database is not empty.';
  end if;
end
$checkpoint_preflight$;

-- =========================================================
-- BASELINE
-- =========================================================
create table public.notes (
  id bigint generated always as identity primary key,
  title text not null,
  description text,
  price numeric,
  page_count integer,
  published boolean default false,
  created_at timestamptz default now()
);

alter table public.notes enable row level security;

-- =========================================================
-- MIGRATION 001 - MARKETPLACE
-- =========================================================
-- Run once, then 002_storage.sql. Transactional; preserves existing notes and IDs.
begin;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'user' check (role in ('user','admin')),
  created_at timestamptz not null default now()
);
-- This marketplace has exactly one content owner.
create unique index if not exists one_marketplace_admin on public.profiles (role) where role = 'admin';

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.profiles where id = (select auth.uid()) and role = 'admin') $$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create or replace function public.create_user_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$ begin
  insert into public.profiles(id,role) values(new.id,'user') on conflict(id) do nothing;
  return new;
end $$;
revoke all on function public.create_user_profile() from public;
drop trigger if exists checkpoint_new_user on auth.users;
create trigger checkpoint_new_user after insert on auth.users for each row execute function public.create_user_profile();
insert into public.profiles(id) select id from auth.users on conflict(id) do nothing;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '',
  created_at timestamptz not null default now()
);
insert into public.categories(name,slug,description) values
('Java','java','Core concepts, collections, and the JVM.'),
('Python','python','Readable code. Strong fundamentals.'),
('Spring Boot','spring-boot','From application basics to backend interviews.'),
('SQL','sql','Queries, joins, and relational thinking.'),
('Data Structures','data-structures','Understand the building blocks of good code.'),
('Microservices','microservices','Think beyond a single service.'),
('REST API','rest-api','Design clear, dependable interfaces.'),
('AWS','aws','Build your cloud fundamentals.'),
('GCP','gcp','Explore the Google Cloud ecosystem.'),
('Docker','docker','Containers, images, and practical workflows.'),
('DevOps','devops','Delivery, automation, and operations.'),
('GenAI','genai','Models, prompting, and modern AI applications.'),
('Agentic AI','agentic-ai','Tools, agents, and intelligent workflows.'),
('System Design','system-design','Make thoughtful architectural tradeoffs.'),
('Project Experience','project-experience','Tell the story behind your work.'),
('Coding Questions','coding-questions','Practice reasoning through problems.'),
('HR Interview','hr-interview','Bring clarity to your career story.')
on conflict(slug) do nothing;

-- The existing notes table and primary key are retained.
alter table public.notes
  add column if not exists slug text,
  add column if not exists short_description text not null default '',
  add column if not exists category_id uuid references public.categories(id) on delete restrict,
  add column if not exists difficulty text not null default 'Beginner',
  add column if not exists experience_level text not null default 'All Levels',
  add column if not exists topics text[] not null default '{}',
  add column if not exists pdf_path text,
  add column if not exists cover_path text,
  add column if not exists featured boolean not null default false,
  add column if not exists popular boolean not null default false,
  add column if not exists search_text text not null default '',
  add column if not exists updated_at timestamptz not null default now();
alter table public.notes alter column price type numeric(12,2) using price::numeric;
-- Deterministic collision-safe slugs for existing rows.
with candidates as (
  select id, coalesce(nullif(trim(both '-' from regexp_replace(lower(title),'[^a-z0-9]+','-','g')),''),'note') base,
  row_number() over(partition by lower(title) order by created_at,id) rn from public.notes where slug is null
)
update public.notes n set slug = c.base || '-' || n.id::text from candidates c where n.id = c.id;
-- Preserve the simple meaningful URL for the existing sample when unique.
update public.notes set slug = 'spring-boot-interview-notes'
where title = 'Spring Boot Interview Notes'
and id = (select id from public.notes where title = 'Spring Boot Interview Notes' order by created_at,id limit 1)
and not exists(select 1 from public.notes where slug = 'spring-boot-interview-notes');
update public.notes set category_id = (select id from public.categories where slug = 'spring-boot')
where title = 'Spring Boot Interview Notes' and category_id is null;
alter table public.notes alter column slug set not null;
create unique index if not exists notes_slug_unique on public.notes(slug);
alter table public.notes add constraint notes_slug_format check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
alter table public.notes add constraint notes_price_valid check(price >= 0 and price <= 9999999999.99);
alter table public.notes add constraint notes_pages_valid check(page_count is null or page_count > 0);
alter table public.notes add constraint notes_difficulty_valid check(difficulty in ('Beginner','Intermediate','Advanced'));
alter table public.notes add constraint notes_experience_valid check(experience_level in ('Fresher','0-2 Years','2-4 Years','4+ Years','All Levels'));
alter table public.notes add constraint notes_title_valid check(length(trim(title)) between 1 and 180);
alter table public.notes add constraint notes_topics_valid check(cardinality(topics) <= 40);

-- Slug FK supports an existing UUID or integer notes primary key.
create table public.note_previews (
  id uuid primary key default gen_random_uuid(),
  note_slug text not null references public.notes(slug) on update cascade on delete cascade,
  storage_path text not null,
  position integer not null default 0 check(position between 0 and 11),
  unique(note_slug,position)
);
create index notes_public_created on public.notes(created_at desc) where published;
create index notes_category on public.notes(category_id);
create index notes_featured on public.notes(featured) where published;
create index notes_public_price on public.notes(price) where published;
create extension if not exists pg_trgm with schema extensions;
create index notes_search on public.notes using gin (search_text extensions.gin_trgm_ops);

create or replace function public.set_note_search_text() returns trigger
language plpgsql set search_path = '' as $$ begin
new.search_text = new.title || ' ' || coalesce(new.description,'') || ' ' || new.short_description || ' ' || array_to_string(new.topics,' ');
return new; end $$;
create trigger checkpoint_note_search before insert or update on public.notes for each row execute function public.set_note_search_text();
update public.notes set search_text = title || ' ' || coalesce(description,'') || ' ' || short_description || ' ' || array_to_string(topics,' ');

create or replace function public.set_note_updated_at() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at = now(); return new; end $$;
create trigger checkpoint_note_updated before update on public.notes for each row execute function public.set_note_updated_at();

-- Replace policies on these marketplace tables to eliminate older permissive policies.
do $$ declare p record; begin
for p in select tablename,policyname from pg_policies where schemaname='public'
and tablename in ('notes','profiles','categories','note_previews')
loop execute format('drop policy %I on public.%I',p.policyname,p.tablename); end loop;
end $$;
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.notes enable row level security;
alter table public.note_previews enable row level security;
revoke all on public.profiles,public.categories,public.notes,public.note_previews from public,anon,authenticated;
grant usage on schema public to anon,authenticated;
grant select on public.profiles to authenticated;
grant select on public.categories,public.notes,public.note_previews to anon,authenticated;
grant insert,update,delete on public.categories,public.notes,public.note_previews to authenticated;
-- Grant access only to the existing notes sequence, if its ID is serial/identity.
do $$ declare seq text; begin
select pg_get_serial_sequence('public.notes','id') into seq;
if seq is not null then execute format('grant usage,select on sequence %s to authenticated',seq); end if;
end $$;
create policy profiles_self_read on public.profiles for select to authenticated using(id = (select auth.uid()));
-- No profile insert/update/delete privileges: roles are provisioned only via trusted SQL.
create policy categories_public_read on public.categories for select to anon,authenticated using(true);
create policy categories_admin_write on public.categories for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy notes_public_read on public.notes for select to anon,authenticated using(published = true or (select public.is_admin()));
create policy notes_admin_write on public.notes for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy previews_public_read on public.note_previews for select to anon,authenticated using(
  exists(select 1 from public.notes n where n.slug = note_slug and n.published = true) or (select public.is_admin())
);
create policy previews_admin_write on public.note_previews for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));

-- Save note + preview records atomically. SECURITY INVOKER keeps RLS active.
create or replace function public.save_marketplace_note(p_id text,p_note jsonb,p_previews jsonb)
returns text language plpgsql security invoker set search_path = '' as $$
declare saved_id text; saved_slug text; begin
if not public.is_admin() then raise exception 'Forbidden' using errcode='42501'; end if;
if jsonb_array_length(p_previews) > 12 then raise exception 'Too many previews'; end if;
if p_id is null then
insert into public.notes(title,slug,short_description,description,category_id,price,page_count,difficulty,experience_level,topics,pdf_path,cover_path,published,featured,popular)
values(p_note->>'title',p_note->>'slug',p_note->>'short_description',p_note->>'description',(p_note->>'category_id')::uuid,
(p_note->>'price')::numeric,(p_note->>'page_count')::integer,p_note->>'difficulty',p_note->>'experience_level',
array(select jsonb_array_elements_text(p_note->'topics')),p_note->>'pdf_path',p_note->>'cover_path',
(p_note->>'published')::boolean,(p_note->>'featured')::boolean,(p_note->>'popular')::boolean)
returning id::text,slug into saved_id,saved_slug;
else
update public.notes set title=p_note->>'title',slug=p_note->>'slug',short_description=p_note->>'short_description',
description=p_note->>'description',category_id=(p_note->>'category_id')::uuid,price=(p_note->>'price')::numeric,
page_count=(p_note->>'page_count')::integer,difficulty=p_note->>'difficulty',experience_level=p_note->>'experience_level',
topics=array(select jsonb_array_elements_text(p_note->'topics')),pdf_path=p_note->>'pdf_path',cover_path=p_note->>'cover_path',
published=(p_note->>'published')::boolean,featured=(p_note->>'featured')::boolean,popular=(p_note->>'popular')::boolean
where id::text=p_id returning id::text,slug into saved_id,saved_slug;
if saved_id is null then raise exception 'Note not found'; end if;
end if;
delete from public.note_previews where note_slug=saved_slug;
insert into public.note_previews(note_slug,storage_path,position)
select saved_slug,value,ordinality-1 from jsonb_array_elements_text(p_previews) with ordinality;
return saved_id;
end $$;
revoke all on function public.save_marketplace_note(text,jsonb,jsonb) from public,anon;
grant execute on function public.save_marketplace_note(text,jsonb,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;


-- =========================================================
-- MIGRATION 002 - STORAGE
-- =========================================================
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


-- =========================================================
-- MIGRATION 003 - FEEDBACK
-- =========================================================
-- Run after 001_marketplace.sql. Additive, one-time migration; does not change notes.
begin;

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('note_request','website','other')),
  name text check (name is null or length(name) between 1 and 100),
  email text check (email is null or (length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  message text not null check (length(trim(message)) between 10 and 2000),
  status text not null default 'new' check (status in ('new','reviewed')),
  created_at timestamptz not null default now()
);
create index feedback_created on public.feedback(created_at desc);
create index feedback_new on public.feedback(created_at desc) where status='new';
alter table public.feedback enable row level security;
revoke all on public.feedback from public,anon,authenticated;
grant select,delete on public.feedback to authenticated;
grant update(status) on public.feedback to authenticated;
create policy feedback_owner_read on public.feedback for select to authenticated using((select public.is_admin()));
create policy feedback_owner_update on public.feedback for update to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy feedback_owner_delete on public.feedback for delete to authenticated using((select public.is_admin()));

-- Public submissions go through this narrow function, never direct table INSERT.
-- No public reads, arbitrary status changes, or client-provided timestamps/IDs.
create function public.submit_feedback(p_category text,p_name text,p_email text,p_message text)
returns void language plpgsql security definer set search_path = '' as $$
declare recent_count integer;
begin
  if p_category is null or p_category not in ('note_request','website','other')
    or p_message is null or length(trim(p_message)) not between 10 and 2000
    or length(coalesce(p_name,'')) > 100
    or length(coalesce(p_email,'')) > 254
    or (nullif(trim(p_email),'') is not null and trim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
  then raise exception 'Invalid feedback' using errcode='22023'; end if;

  -- Serialize this small critical section so concurrent requests cannot bypass the cap.
  perform pg_advisory_xact_lock(73502109);
  -- An identical retry within ten minutes is a successful no-op.
  if exists(select 1 from public.feedback
    where category=p_category and message=trim(p_message)
    and coalesce(email,'')=lower(trim(coalesce(p_email,'')))
    and created_at > now()-interval '10 minutes') then return; end if;
  select count(*) into recent_count from public.feedback where created_at > now()-interval '10 minutes';
  if recent_count >= 30 then raise exception 'Feedback limit reached' using errcode='P0001'; end if;

  insert into public.feedback(category,name,email,message)
  values(p_category,nullif(trim(p_name),''),nullif(lower(trim(p_email)),''),trim(p_message));
end $$;
revoke all on function public.submit_feedback(text,text,text,text) from public;
grant execute on function public.submit_feedback(text,text,text,text) to anon,authenticated;
notify pgrst, 'reload schema';
commit;


-- =========================================================
-- MIGRATION 004 - PRICING AND PDF PREVIEWS
-- =========================================================
-- Apply AFTER 001, 002 and 003, immediately before the matching application release.
-- No storage objects are changed. Review docs/pricing-pdf-preview-rollout.md first.
begin;
-- Abort rather than silently changing a free/missing legacy price.
do $$ begin
 if exists(select 1 from public.notes where price is null or price <= 0) then
 raise exception 'Resolve legacy zero/null prices with the owner before applying 004'; end if;
end $$;
alter table public.notes
 add column original_price numeric(12,2),
 add column discounted_price numeric(12,2),
 add column public_preview_page_count integer not null default 0,
 add column locked_preview_page_count integer not null default 0,
 add column cover_source text;
update public.notes set original_price=price, discounted_price=price,
 cover_source=case when cover_path is not null then 'uploaded' else null end,
 public_preview_page_count=(select count(*) from public.note_previews p where p.note_slug=notes.slug);
alter table public.notes
 alter column original_price set not null,
 alter column discounted_price set not null,
 add constraint notes_discount_prices_valid check(original_price > 0 and discounted_price > 0 and discounted_price <= original_price),
 add constraint notes_price_alias_valid check(price=discounted_price),
 add constraint notes_preview_counts_valid check(public_preview_page_count >= 0 and locked_preview_page_count >= 0 and public_preview_page_count+locked_preview_page_count <= 100 and (public_preview_page_count+locked_preview_page_count=0 or (page_count is not null and public_preview_page_count+locked_preview_page_count <= page_count))),
 add constraint notes_cover_source_valid check((cover_path is null and cover_source is null) or (cover_path is not null and cover_source is not null and cover_source in ('uploaded','generated')));
-- price remains a compatibility alias for filtering/sorting and older readers.
create function public.sync_note_price() returns trigger language plpgsql set search_path='' as $$ begin
 if new.original_price is null then new.original_price=new.price; end if;
 if new.discounted_price is null then new.discounted_price=new.price; end if;
 new.price=new.discounted_price;
 return new; end $$;
create trigger checkpoint_note_price before insert or update on public.notes for each row execute function public.sync_note_price();
alter table public.note_previews
 drop constraint note_previews_position_check,
 add column page_number integer,
 add column preview_type text not null default 'public';
update public.note_previews set page_number=position+1;
alter table public.note_previews
 alter column page_number set not null,
 add constraint previews_position_valid check(position between 0 and 99),
 add constraint previews_page_valid check(page_number=position+1),
 add constraint previews_type_valid check(preview_type in ('public','locked'));
create or replace function public.save_marketplace_note(p_id text,p_note jsonb,p_previews jsonb)
returns text language plpgsql security invoker set search_path = '' as $$
declare saved_id text; saved_slug text; begin
if not public.is_admin() then raise exception 'Forbidden' using errcode='42501'; end if;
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
insert into public.notes(title,slug,short_description,description,category_id,price,original_price,discounted_price,public_preview_page_count,locked_preview_page_count,cover_source,page_count,difficulty,experience_level,topics,pdf_path,cover_path,published,featured,popular)
values(p_note->>'title',p_note->>'slug',p_note->>'short_description',p_note->>'description',(p_note->>'category_id')::uuid,
(p_note->>'discounted_price')::numeric,(p_note->>'original_price')::numeric,(p_note->>'discounted_price')::numeric,(p_note->>'public_preview_page_count')::integer,(p_note->>'locked_preview_page_count')::integer,p_note->>'cover_source',(p_note->>'page_count')::integer,p_note->>'difficulty',p_note->>'experience_level',
array(select jsonb_array_elements_text(p_note->'topics')),p_note->>'pdf_path',p_note->>'cover_path',
(p_note->>'published')::boolean,(p_note->>'featured')::boolean,(p_note->>'popular')::boolean)
returning id::text,slug into saved_id,saved_slug;
else
update public.notes set title=p_note->>'title',slug=p_note->>'slug',short_description=p_note->>'short_description',
description=p_note->>'description',category_id=(p_note->>'category_id')::uuid,price=(p_note->>'discounted_price')::numeric,original_price=(p_note->>'original_price')::numeric,discounted_price=(p_note->>'discounted_price')::numeric,public_preview_page_count=(p_note->>'public_preview_page_count')::integer,locked_preview_page_count=(p_note->>'locked_preview_page_count')::integer,cover_source=p_note->>'cover_source',
page_count=(p_note->>'page_count')::integer,difficulty=p_note->>'difficulty',experience_level=p_note->>'experience_level',
topics=array(select jsonb_array_elements_text(p_note->'topics')),pdf_path=p_note->>'pdf_path',cover_path=p_note->>'cover_path',
published=(p_note->>'published')::boolean,featured=(p_note->>'featured')::boolean,popular=(p_note->>'popular')::boolean
where id::text=p_id returning id::text,slug into saved_id,saved_slug;
if saved_id is null then raise exception 'Note not found'; end if;
end if;
delete from public.note_previews where note_slug=saved_slug;
insert into public.note_previews(note_slug,storage_path,position,page_number,preview_type)
select saved_slug,value->>'storage_path',ordinality-1,(value->>'page_number')::integer,value->>'preview_type' from jsonb_array_elements(p_previews) with ordinality;
return saved_id;
end $$;
revoke all on function public.save_marketplace_note(text,jsonb,jsonb) from public,anon;
grant execute on function public.save_marketplace_note(text,jsonb,jsonb) to authenticated;

-- Public REST callers must not be able to select private PDF metadata.
revoke select on public.notes from public,anon,authenticated;
grant select(id,title,slug,short_description,description,price,original_price,discounted_price,page_count,category_id,difficulty,experience_level,topics,cover_path,cover_source,public_preview_page_count,locked_preview_page_count,featured,popular,published,search_text,created_at,updated_at) on public.notes to anon,authenticated;
-- Single-row admin read: explicit authorization, fixed search path, no anonymous execution.
create function public.get_admin_note(p_id text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.is_admin() then raise exception 'Forbidden' using errcode='42501'; end if;
 select to_jsonb(n) || jsonb_build_object(
 'category',(select to_jsonb(c) from public.categories c where c.id=n.category_id),
 'previews',coalesce((select jsonb_agg(to_jsonb(p) order by p.position) from public.note_previews p where p.note_slug=n.slug),'[]'::jsonb))
 into result from public.notes n where n.id::text=p_id;
 return result;
end $$;
revoke all on function public.get_admin_note(text) from public,anon;
grant execute on function public.get_admin_note(text) to authenticated;
notify pgrst, 'reload schema';
commit;


-- =========================================================
-- MIGRATION 005 - CONFIGURABLE PDF UPLOAD LIMIT
-- =========================================================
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


-- =========================================================
-- MIGRATION 006 - CASHFREE PAYMENTS
-- =========================================================
-- Review before remote execution. No changes to notes grants or Storage policies.
begin;
create table public.orders (
 id uuid primary key default gen_random_uuid(),
 environment text not null check(environment in ('sandbox','production')),
 user_id uuid not null references auth.users(id) on delete restrict,
 note_slug text not null references public.notes(slug) on update cascade on delete restrict,
 note_title text not null, merchant_order_id text not null unique, cashfree_order_id text,
 amount numeric(12,2) not null constraint orders_amount_minimum check(amount>=1.00), currency text not null default 'INR' check(currency='INR'),
 status text not null default 'created' check(status in ('created','pending','paid','failed','cancelled','refunded')),
 customer_email text not null, customer_name text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 minutes', checked_at timestamptz, paid_at timestamptz,
 unique(id,user_id,note_slug,environment), unique(environment,cashfree_order_id),
 constraint orders_id_environment_key unique(id,environment)
);
create index orders_customer on public.orders(user_id,environment,created_at desc);
create index orders_reporting on public.orders(environment,status,created_at desc);
create table public.payments (
 id uuid primary key default gen_random_uuid(),order_id uuid not null,
 environment text not null check(environment in ('sandbox','production')),cashfree_payment_id text not null,
 status text not null check(status in ('SUCCESS','PENDING','FAILED','USER_DROPPED','VOID','CANCELLED','NOT_ATTEMPTED')),
 amount numeric(12,2) not null constraint payments_amount_minimum check(amount>=1.00),currency text not null check(currency='INR'),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(environment,cashfree_payment_id),
 constraint payments_order_environment_fkey foreign key(order_id,environment) references public.orders(id,environment) on delete restrict
);
create index payments_order on public.payments(order_id);
create table public.purchases (
 id uuid primary key default gen_random_uuid(),user_id uuid not null,note_slug text not null,environment text not null,
 order_id uuid not null unique,purchased_at timestamptz not null default now(),unique(user_id,note_slug,environment),
 foreign key(order_id,user_id,note_slug,environment) references public.orders(id,user_id,note_slug,environment) on update cascade on delete restrict
);
create table public.payment_events (
 id uuid primary key default gen_random_uuid(),order_id uuid not null,
 environment text not null check(environment in ('sandbox','production')),
 event_key text not null constraint payment_events_key_nonempty check(event_key ~ '[^[:space:]]'),
 status text not null constraint payment_events_status_valid check(status in ('created','pending','paid','failed','cancelled','refunded')),
 created_at timestamptz not null default now(),
 constraint payment_events_environment_key unique(environment,event_key),
 constraint payment_events_order_environment_fkey foreign key(order_id,environment) references public.orders(id,environment) on delete restrict
);
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.purchases enable row level security;
alter table public.payment_events enable row level security;
revoke all on public.orders,public.payments,public.purchases,public.payment_events from public,anon,authenticated;
grant select on public.orders,public.payments,public.purchases,public.payment_events to authenticated;
grant all on public.orders,public.payments,public.purchases,public.payment_events to service_role;
create policy orders_read on public.orders for select to authenticated using(user_id=(select auth.uid()) or (select public.is_admin()));
create policy purchases_read on public.purchases for select to authenticated using(user_id=(select auth.uid()) or (select public.is_admin()));
create policy payments_read on public.payments for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and (o.user_id=(select auth.uid()) or (select public.is_admin()))));
create policy payment_events_admin_read on public.payment_events for select to authenticated using((select public.is_admin()));

-- Service-only reservation: price comes from the locked database row, never the browser.
create function public.reserve_payment_order(p_user uuid,p_slug text,p_environment text,p_email text,p_name text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n public.notes; o public.orders; new_id uuid:=gen_random_uuid();
begin
 if p_environment not in ('sandbox','production') or p_user is null or nullif(p_email,'') is null then raise exception 'Invalid order'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 if exists(select 1 from public.purchases where user_id=p_user and note_slug=p_slug and environment=p_environment) then raise exception 'Already purchased' using errcode='P0002'; end if;
 select * into n from public.notes where slug=p_slug and published=true for share;
 if not found or n.discounted_price is null or n.discounted_price<1.00 or nullif(n.pdf_path,'') is null then raise exception 'Note unavailable' using errcode='P0002'; end if;
 -- Reuse ACTIVE provider orders, including a failed attempt, until their fixed expiry.
 select * into o from public.orders where user_id=p_user and note_slug=p_slug and environment=p_environment and status in ('created','pending','failed','cancelled') and expires_at>now() order by created_at desc limit 1;
 if found then return to_jsonb(o); end if;
 if (select count(*) from public.orders where user_id=p_user and environment=p_environment and created_at>now()-interval '1 hour')>=10 then raise exception 'Too many orders' using errcode='P0003'; end if;
 insert into public.orders(id,environment,user_id,note_slug,note_title,merchant_order_id,amount,customer_email,customer_name)
 values(new_id,p_environment,p_user,n.slug,n.title,'cp_'||left(p_environment,1)||'_'||replace(new_id::text,'-',''),n.discounted_price,p_email,left(p_name,150)) returning * into o;
 return to_jsonb(o);
end $$;

-- Only trusted server verification can call this atomic, monotonic fulfillment RPC.
create function public.record_verified_payment(p_order uuid,p_environment text,p_merchant text,p_provider_order text,p_customer uuid,p_amount numeric,p_currency text,p_provider_status text,p_payment text,p_payment_status text,p_event text)
returns text language plpgsql security definer set search_path='' as $$
declare o public.orders; prior public.payments; target text;
begin
 if p_event is null or p_event !~ '[^[:space:]]' then raise exception 'Invalid payment event key' using errcode='23514'; end if;
 select * into o from public.orders where id=p_order for update;
 if not found or o.environment is distinct from p_environment or o.merchant_order_id is distinct from p_merchant or o.user_id is distinct from p_customer or o.amount is distinct from p_amount or p_currency is distinct from 'INR' or nullif(p_provider_order,'') is null or (o.cashfree_order_id is not null and o.cashfree_order_id<>p_provider_order) then raise exception 'Payment verification mismatch'; end if;
 if p_provider_status is null or p_provider_status not in ('ACTIVE','PAID','EXPIRED','TERMINATED','TERMINATION_REQUESTED') then raise exception 'Invalid provider status'; end if;
 if p_payment_status is not null and p_payment_status not in ('SUCCESS','PENDING','FAILED','USER_DROPPED','VOID','CANCELLED','NOT_ATTEMPTED') then raise exception 'Invalid payment status'; end if;
 if p_payment_status='SUCCESS' and (p_provider_status<>'PAID' or nullif(p_payment,'') is null) then raise exception 'Unconfirmed payment'; end if;
 if nullif(p_payment,'') is not null then
 select * into prior from public.payments where environment=p_environment and cashfree_payment_id=p_payment;
 if found and prior.order_id<>o.id then raise exception 'Payment belongs to another order'; end if;
 insert into public.payments(order_id,environment,cashfree_payment_id,status,amount,currency) values(o.id,o.environment,p_payment,p_payment_status,p_amount,p_currency)
 on conflict(environment,cashfree_payment_id) do update set status=case when public.payments.status='SUCCESS' then 'SUCCESS' else excluded.status end,updated_at=now() where public.payments.order_id=excluded.order_id;
 if not found then raise exception 'Payment belongs to another order'; end if;
 end if;
 target:=case when p_provider_status='PAID' and p_payment_status='SUCCESS' then 'paid' when p_provider_status in ('EXPIRED','TERMINATED') then 'cancelled' when p_payment_status='FAILED' then 'failed' when p_payment_status in ('USER_DROPPED','CANCELLED','VOID') then 'cancelled' else 'pending' end;
 if o.status in ('paid','refunded') then target:=o.status; end if;
 update public.orders set status=target,cashfree_order_id=p_provider_order,updated_at=now(),checked_at=now(),paid_at=case when target='paid' then coalesce(paid_at,now()) else paid_at end where id=o.id;
 if target='paid' then insert into public.purchases(user_id,note_slug,environment,order_id) values(o.user_id,o.note_slug,o.environment,o.id) on conflict(user_id,note_slug,environment) do nothing; end if;
 insert into public.payment_events(order_id,environment,event_key,status) values(o.id,o.environment,p_event,target) on conflict(environment,event_key) do nothing;
 return target;
end $$;

-- Browser status polling only. Signed webhooks always reconcile without this claim.
create function public.claim_payment_check(p_order uuid) returns boolean language sql security definer set search_path='' as $$
 with claimed as (update public.orders set checked_at=now() where id=p_order and (checked_at is null or checked_at<now()-interval '5 seconds') returning id) select exists(select 1 from claimed)
$$;
-- Safe library metadata remains readable if a purchased note is later unpublished.
create function public.my_payment_library(p_environment text)
returns table(note_slug text,title text,cover_path text,amount numeric,purchased_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.note_slug,o.note_title,n.cover_path,o.amount,p.purchased_at from public.purchases p join public.orders o on o.id=p.order_id join public.notes n on n.slug=p.note_slug
 where p.user_id=(select auth.uid()) and p.environment=p_environment and o.status='paid' order by p.purchased_at desc
$$;
-- Aggregate inside PostgreSQL so REST pagination cannot truncate revenue.
create function public.payment_admin_report(p_environment text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 select jsonb_build_object('revenue',coalesce(sum(amount) filter(where status='paid'),0),'paid',count(*) filter(where status='paid'),'pending',count(*) filter(where status in ('created','pending')),'failed',count(*) filter(where status='failed'),'customers',count(distinct user_id) filter(where status='paid'),'average',coalesce(avg(amount) filter(where status='paid'),0),
 'products',(select count(*) from public.purchases p join public.orders po on po.id=p.order_id where p.environment=p_environment and po.status='paid'),
 'notes',coalesce((select jsonb_agg(x) from (select note_slug,max(note_title) title,count(*) quantity,sum(amount) revenue from public.orders where environment=p_environment and status='paid' group by note_slug order by sum(amount) desc limit 50) x),'[]'::jsonb),
 'daily',coalesce((select jsonb_agg(x) from (select (paid_at at time zone 'Asia/Kolkata')::date as day,sum(amount) revenue from public.orders where environment=p_environment and status='paid' and paid_at>now()-interval '90 days' group by 1 order by 1) x),'[]'::jsonb)) into result from public.orders where environment=p_environment;
 return result;
end $$;
create function public.payment_customers(p_environment text,p_offset integer default 0)
returns table(user_id uuid,email text,name text,first_purchase timestamptz,last_purchase timestamptz,purchases bigint,spend numeric)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 return query select o.user_id,(array_agg(o.customer_email order by o.paid_at desc))[1],(array_agg(o.customer_name order by o.paid_at desc))[1],min(o.paid_at),max(o.paid_at),count(*),sum(o.amount) from public.orders o where o.environment=p_environment and o.status='paid' group by o.user_id order by max(o.paid_at) desc limit 50 offset greatest(0,p_offset);
end $$;
revoke all on function public.reserve_payment_order(uuid,text,text,text,text),public.record_verified_payment(uuid,text,text,text,uuid,numeric,text,text,text,text,text),public.claim_payment_check(uuid) from public,anon,authenticated;
grant execute on function public.reserve_payment_order(uuid,text,text,text,text),public.record_verified_payment(uuid,text,text,text,uuid,numeric,text,text,text,text,text),public.claim_payment_check(uuid) to service_role;
revoke all on function public.my_payment_library(text),public.payment_admin_report(text),public.payment_customers(text,integer) from public,anon;
grant execute on function public.my_payment_library(text),public.payment_admin_report(text),public.payment_customers(text,integer) to authenticated;
commit;



-- =========================================================
-- MIGRATION 007 - PRIVATE PDF SERVICE READ
-- =========================================================
-- Server-only metadata read for the authenticated, entitlement-checked library route.
-- BYPASSRLS does not bypass PostgreSQL column/table privileges.
-- No browser-role grants, Storage changes, or data changes.
begin;
grant select (slug, pdf_path) on public.notes to service_role;
commit;


-- =========================================================
-- MIGRATION 008 - CREATOR MARKETPLACE
-- =========================================================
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
