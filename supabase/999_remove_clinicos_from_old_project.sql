-- ===========================================================================
-- REMOVAL SCRIPT — clinicOS objects only, from the OLD shared project
--   project ref: ystbwwvoqojfmmbqopmm
--
-- ⚠️  DO NOT RUN until (a) clinicOS is verified live on dntddhvtoqlqkclyfngi
--     and (b) the owner has explicitly approved the removal.
--
-- What this script touches:  public.clinics, public.doctors, public.visits,
--                            public.clinic_members, public.expenses + the
--                            clinicOS functions/triggers/policies/indexes.
--
-- What it must NEVER touch (and does not):
--   • storage.buckets / storage.objects  — 1 bucket, 14 files
--   • auth.users                          — the owner's login
--   • any other app's tables, extensions, or settings
--
-- Rollback: rerun supabase/000_clinicos_full_schema.sql + seed_green_hospital.sql
-- on this project (the clinic row is preserved in the repo).
-- ===========================================================================

-- ---------------------------------------------------------------- 0. LOOK
-- Run this block FIRST and read the output before running anything below.
select 'clinics' as t, count(*) from public.clinics
union all select 'clinic_members', count(*) from public.clinic_members
union all select 'doctors',   count(*) from public.doctors
union all select 'visits',    count(*) from public.visits
union all select 'expenses',  count(*) from public.expenses;

select 'storage.buckets' as t, count(*) from storage.buckets
union all select 'storage.objects', count(*) from storage.objects
union all select 'auth.users',      count(*) from auth.users;

-- Every public table that is NOT clinicOS — these must stay. Expect this list
-- to contain only the other app's tables (or nothing).
select tablename from pg_tables
 where schemaname = 'public'
   and tablename not in ('clinics','doctors','visits','clinic_members','expenses')
 order by 1;

-- ------------------------------------------------------- 1. realtime detach
do $$
declare t text;
begin
  foreach t in array array['clinics','doctors','visits','clinic_members','expenses'] loop
    if exists (select 1 from pg_publication_tables
                where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime drop table public.%I', t);
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------- 2. functions
-- Dropped before the tables so no dependency errors. All are clinicOS-only.
drop function if exists public.register_visit(uuid, uuid, text, text, text, text, text);
drop function if exists public.create_clinic_for_current_user(text, text, text);
drop function if exists public.add_clinic_member_by_email(uuid, text, text);
drop function if exists public.list_clinic_members(uuid);
drop function if exists public.is_clinic_member(uuid);
drop function if exists public.is_clinic_owner(uuid);
drop function if exists public.guard_doctor_delete();
drop function if exists public.touch_updated_at();

-- --------------------------------------------------------------- 3. tables
-- Cascade order: children first, clinics last. `cascade` also removes the
-- remaining triggers, policies, indexes and grants belonging to these tables.
drop table if exists public.expenses       cascade;
drop table if exists public.visits         cascade;
drop table if exists public.doctors        cascade;
drop table if exists public.clinic_members cascade;
drop table if exists public.clinics        cascade;

-- ----------------------------------------------------------------- 4. VERIFY
-- Expect: no rows for the five clinicOS tables.
select tablename from pg_tables
 where schemaname = 'public'
   and tablename in ('clinics','doctors','visits','clinic_members','expenses');

-- Expect: 1 bucket, 14 objects — unchanged.
select (select count(*) from storage.buckets) as buckets,
       (select count(*) from storage.objects) as objects,
       (select count(*) from auth.users)      as auth_users;
