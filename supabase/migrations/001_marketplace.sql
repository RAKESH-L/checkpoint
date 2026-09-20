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
