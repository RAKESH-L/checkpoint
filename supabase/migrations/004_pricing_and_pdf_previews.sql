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
