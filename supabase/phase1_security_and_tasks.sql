-- ════════════════════════════════════════════════════════════════════
-- Homebase — Phase 1: security lockdown + tasks table
-- Run in the Supabase SQL editor. Safe to run more than once.
--
-- STEP 0 (read-only) — see what's exposed right now. Run this first and
-- keep the output so you can compare after.
-- ════════════════════════════════════════════════════════════════════
--   select c.relname as table_name,
--          c.relrowsecurity as rls_on,
--          exists (select 1 from information_schema.columns col
--                  where col.table_schema = 'public' and col.table_name = c.relname
--                    and col.column_name = 'organization_id') as has_org_column,
--          (select string_agg(p.policyname || ' → ' || array_to_string(p.roles, ','), '; ')
--             from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policies,
--          has_table_privilege('anon', c.oid, 'SELECT') as anon_can_read
--   from pg_class c join pg_namespace n on n.oid = c.relnamespace
--   where n.nspname = 'public' and c.relkind = 'r'
--   order by 1;


-- ════════════════════════════════════════════════════════════════════
-- STEP 1 — tasks table (used by the new Tasks page and Today)
-- ════════════════════════════════════════════════════════════════════
create table if not exists public.tasks (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  title            text not null,
  notes            text,
  assignee         text,
  due_date         date,
  done             boolean not null default false,
  done_at          timestamptz,
  -- set for tasks Homebase creates automatically (e.g. "lead-call:<lead id>")
  source_key       text,
  created_by       uuid default auth.uid(),
  created_by_name  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create unique index if not exists tasks_org_source_key on public.tasks (organization_id, source_key) where source_key is not null;
create index if not exists tasks_org_due on public.tasks (organization_id, due_date);

-- Fill organization_id automatically when the app doesn't send it.
create or replace function public.tasks_set_org()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.organization_id is null then
    select organization_id into new.organization_id
    from public.organization_members where user_id = auth.uid() limit 1;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists tasks_set_org on public.tasks;
create trigger tasks_set_org before insert or update on public.tasks
  for each row execute function public.tasks_set_org();


-- ════════════════════════════════════════════════════════════════════
-- STEP 2 — lock down every table
--   • turns RLS on everywhere
--   • removes the old "Allow all for anon" policies and anon access
--   • tables with organization_id: members only see their own org's rows
--   • tables without organization_id: signed-in users only (listed in the
--     NOTICE output — these need an organization_id column next)
-- ════════════════════════════════════════════════════════════════════
do $$
declare
  t record;
  p record;
  has_org boolean;
  remaining int;
begin
  for t in
    select c.relname as name
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      -- membership tables keep their own hand-written policies
      and c.relname not in ('organizations', 'organization_members', 'org_members', 'org_invites')
  loop
    execute format('alter table public.%I enable row level security', t.name);
    execute format('revoke all on public.%I from anon', t.name);

    -- drop any policy that lets the anon role (or everyone) in
    for p in
      select policyname from pg_policies
      where schemaname = 'public' and tablename = t.name
        and ('anon' = any(roles) or 'public' = any(roles))
        and (qual is null or qual = 'true' or with_check = 'true')
    loop
      execute format('drop policy if exists %I on public.%I', p.policyname, t.name);
    end loop;

    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = t.name and column_name = 'organization_id'
    ) into has_org;

    if has_org then
      -- replace with org-scoped policies (named hb_org_*) for signed-in users
      execute format('drop policy if exists hb_org_select on public.%I', t.name);
      execute format('drop policy if exists hb_org_insert on public.%I', t.name);
      execute format('drop policy if exists hb_org_update on public.%I', t.name);
      execute format('drop policy if exists hb_org_delete on public.%I', t.name);
      execute format('create policy hb_org_select on public.%I for select to authenticated using (organization_id in (select public.user_organization_ids()))', t.name);
      execute format('create policy hb_org_insert on public.%I for insert to authenticated with check (organization_id is null or organization_id in (select public.user_organization_ids()))', t.name);
      execute format('create policy hb_org_update on public.%I for update to authenticated using (organization_id in (select public.user_organization_ids())) with check (organization_id in (select public.user_organization_ids()))', t.name);
      execute format('create policy hb_org_delete on public.%I for delete to authenticated using (organization_id in (select public.user_organization_ids()))', t.name);
    else
      select count(*) into remaining from pg_policies where schemaname = 'public' and tablename = t.name;
      if remaining = 0 then
        execute format('create policy hb_signed_in on public.%I for all to authenticated using (true) with check (true)', t.name);
        raise notice 'NO organization_id: % — signed-in users can see all rows. Add organization_id next.', t.name;
      end if;
    end if;
  end loop;

  -- membership tables: RLS on and no anon access, existing policies kept
  for t in
    select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and c.relname in ('organizations', 'organization_members', 'org_members', 'org_invites')
  loop
    execute format('alter table public.%I enable row level security', t.name);
    execute format('revoke all on public.%I from anon', t.name);
  end loop;
end $$;


-- ════════════════════════════════════════════════════════════════════
-- STEP 3 — calendar feeds (do this AFTER adding SUPABASE_SERVICE_KEY and
-- CALENDAR_FEED_TOKEN to Netlify's environment variables, then redeploying)
--
-- Right now /api/calendar.ics and /api/consults.ics are public: anyone with
-- the link sees every client's name and address. Phase 1 code makes the
-- feeds use the service key and require ?token=<CALENDAR_FEED_TOKEN>.
-- Once that's live, stop the anon key from calling the feed functions:
-- ════════════════════════════════════════════════════════════════════
--   revoke execute on function public.get_calendar_leads() from anon, public;
--   revoke execute on function public.get_calendar_project_events() from anon, public;
--   revoke execute on function public.get_calendar_consults() from anon, public;
--   (run STEP 0 again to confirm nothing says anon_can_read = true)
