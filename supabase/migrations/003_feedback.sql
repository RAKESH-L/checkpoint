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
