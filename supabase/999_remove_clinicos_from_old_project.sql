-- ===========================================================================
-- REMOVAL SCRIPT — clinicOS-only objects, from the OLD project
--   project ref: ystbwwvoqojfmmbqopmm   (owner: school management system)
--
-- ⚠️  NOT EXECUTED. Runs only after the owner's explicit approval, and only
--     after clinicOS is verified live on dntddhvtoqlqkclyfngi.
--
-- ---------------------------------------------------------------------------
-- AUDIT (read-only, done 2026-12-04) — what this project actually holds
-- ---------------------------------------------------------------------------
--   public schema, ALL tables:  clinics, clinic_members, doctors, expenses,
--                               visits            ← every one is clinicOS
--   public foreign keys pointing outside public:  none
--   public views:               none
--
--   NOT clinicOS — must survive byte-identical:
--     storage bucket  profile-photos   (private, 5 MB limit,
--                                      created 2026-09-10, 14 files, 858 KB)
--     storage objects 14 files under  photos/  (uploads 2026-09-15 … 2026-10-30)
--     auth.users      1 row (the school owner's login)
--     auth.*          sessions, identities, …
--     realtime / storage / vault / supabase_migrations — untouched schemas
--
--   Evidence that profile-photos belongs to the SCHOOL app, not clinicOS:
--     School-management-system/server/src/lib/storage/supabase.ts documents a
--     PRIVATE bucket holding student/minor profile photos. clinicOS has no
--     storage code at all (grep of src/ returns nothing).
--     Bucket age (Sep 10) also predates clinicOS (created Dec 2).
--
--   So: nothing in this script references storage.* or auth.* except reads.
--
-- ---------------------------------------------------------------------------
-- TWO ORDERING TRAPS (learned the hard way — the first two attempts rolled back)
-- ---------------------------------------------------------------------------
--   1. realtime detach must run as its OWN top-level statement. Inside a DO
--      block the catalog cache is stale after the drop, so a later
--      `drop table ... restrict` still sees the publication member and fails.
--   2. `register_visit()` RETURNS public.visits (the row type), which is a
--      normal dependency — the table cannot be restricted-dropped while the
--      function exists. Function goes BEFORE the tables; the other functions
--      (which only REFERENCE the tables from their bodies) can go after.
--
-- ---------------------------------------------------------------------------
-- BASELINE FINGERPRINTS (captured 2026-12-04, before any change)
-- ---------------------------------------------------------------------------
--   storage.objects  files 14 | 859453 bytes | md5 b25aaab7b1a75a11c20cbda4264b6f33
--   storage.buckets  bucket_fingerprint    md5 50875ab9e30f7b36e94ab187b018102c
--                    (profile-photos, private, 5242880, 2026-09-10 08:22:46 UTC)
--   auth.users       1 row, id bfff6b9f-b8ec-4a43-8619-9b9f641157b8
--                    last_sign_in_at 2026-12-02 16:36:31 UTC
--
--   The transaction below re-computes these fingerprints after the drop and
--   raises (rolling everything back) if any one of them differs.
-- ===========================================================================

-- ---------------------------------------------------------------- 0. LOOK
-- Run these first and read the output. Both must match the audit above.
select tablename from pg_tables
 where schemaname = 'public'
 order by 1;                       -- expect exactly the 5 clinicOS tables

select (select count(*) from storage.buckets) as buckets,   -- expect 1
       (select count(*) from storage.objects) as objects,   -- expect 14
       (select count(*) from auth.users)      as auth_users -- expect 1
;

-- ------------------------------------------------- 1. GUARDED REMOVAL
-- One statement = one transaction. Counts of the school's assets are captured
-- before the drop and re-checked after; any change raises and rolls everything
-- back. `restrict` (the default) means an unexpected dependency aborts the
-- whole thing instead of silently cascading into someone else's object.
do $$
declare
  v_tables text[] := array['expenses','visits','doctors','clinic_members','clinics'];
  v_funcs  text[] := array[
    'public.register_visit(uuid, uuid, text, text, text, text, text)',
    'public.create_clinic_for_current_user(text, text, text)',
    'public.add_clinic_member_by_email(uuid, text, text)',
    'public.list_clinic_members(uuid)',
    'public.is_clinic_member(uuid)',
    'public.is_clinic_owner(uuid)',
    'public.guard_doctor_delete()'
  ];
  v_buckets_before bigint;
  v_objects_before bigint;
  v_users_before   bigint;
  v_fp_before        text;
  v_fp_after         text;
  v_bucket_fp_before text;
  v_bucket_fp_after  text;
  v_strangers      text;
  v_leftover       bigint;
  t text;
  f text;
begin
  ---------------------------------------------------------- pre-flight
  select count(*) into v_buckets_before from storage.buckets;
  select count(*) into v_objects_before from storage.objects;
  select count(*) into v_users_before   from auth.users;

  -- Byte-level fingerprint of the school's files: name + size + updated_at.
  select md5(string_agg(name || ':' || coalesce(metadata->>'size','0') || ':' || updated_at::text, '|' order by name))
    into v_fp_before from storage.objects;
  -- Bucket settings fingerprint (public flag, size limit, timestamps).
  select md5(string_agg(id || '|' || name || '|' || public::text || '|' || coalesce(file_size_limit::text,'') || '|' || created_at::text, '|' order by id))
    into v_bucket_fp_before from storage.buckets;

  -- Refuse to run if any public table other than clinicOS exists: that would
  -- mean this is somebody else's database, and `cascade` could reach it.
  select string_agg(tablename, ', ') into v_strangers
    from pg_tables
   where schemaname = 'public'
     and tablename <> all (v_tables);
  if v_strangers is not null then
    raise exception 'ABORT — unexpected tables in public: %. Nothing was dropped.', v_strangers;
  end if;

  -- Refuse to touch the school's bucket under any circumstance.
  if exists (select 1 from storage.buckets where id <> 'profile-photos') then
    raise exception 'ABORT — unexpected bucket found. Nothing was dropped.';
  end if;

  ------------------------------------------------------ realtime detach
  foreach t in array v_tables loop
    if exists (select 1 from pg_publication_tables
                where pubname = 'supabase_realtime'
                  and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime drop table public.%I', t);
    end if;
  end loop;

  ------------------------------------- function that returns a table type
  -- `register_visit()` returns public.visits (row type = normal dependency),
  -- so it must be dropped BEFORE the tables. Same for anything returning a
  -- row type — check with pg_depend if a future table is added.
  execute 'drop function if exists public.register_visit(uuid, uuid, text, text, text, text, text) restrict';

  -------------------------------------------------------------- tables
  -- Children first. `restrict` everywhere: a surprise FK or view => hard stop.
  -- Policies, triggers and indexes are dropped together with their table.
  foreach t in array v_tables loop
    execute format('drop table if exists public.%I restrict', t);
  end loop;

  ------------------------------------------------------- remaining functions
  foreach f in array v_funcs loop
    if f not like '%register_visit%' then
      execute format('drop function if exists %s restrict', f);
    end if;
  end loop;
  execute 'drop function if exists public.touch_updated_at() restrict';

  ------------------------------------------------------------- verify
  select count(*) into v_leftover from pg_tables
   where schemaname = 'public' and tablename = any (v_tables);
  if v_leftover <> 0 then
    raise exception 'ABORT — % clinicOS table(s) still present. Rolled back.', v_leftover;
  end if;

  if (select count(*) from storage.buckets) <> v_buckets_before
     or (select count(*) from storage.objects) <> v_objects_before
     or (select count(*) from auth.users)      <> v_users_before then
    raise exception 'ABORT — school asset counts changed during the drop. Rolled back.';
  end if;

  -- Counts can match while contents differ; compare the fingerprints too.
  select md5(string_agg(name || ':' || coalesce(metadata->>'size','0') || ':' || updated_at::text, '|' order by name))
    into v_fp_after from storage.objects;
  select md5(string_agg(id || '|' || name || '|' || public::text || '|' || coalesce(file_size_limit::text,'') || '|' || created_at::text, '|' order by id))
    into v_bucket_fp_after from storage.buckets;

  if v_fp_after is distinct from v_fp_before then
    raise exception 'ABORT — storage object fingerprint changed (%). Rolled back.', v_fp_after;
  end if;
  if v_bucket_fp_after is distinct from v_bucket_fp_before then
    raise exception 'ABORT — bucket settings fingerprint changed. Rolled back.';
  end if;

  raise notice 'Done. Dropped 5 clinicOS tables + 8 functions. School untouched: % bucket(s), % object(s), % auth user(s), fingerprint % (identical).',
    v_buckets_before, v_objects_before, v_users_before, v_fp_after;
end $$;

-- --------------------------------- 1b. migration history (metadata only)
-- The project's migration log holds 11 rows, ALL of them clinicOS:
--   create_clinicos_tables, auth_membership_rls_realtime, add_member_by_email,
--   fix_add_member_ambiguous_columns, add_visit_history_and_owner_email,
--   force_postgrest_schema_reload, restore_authenticator_schema_usage,
--   revert_speculative_authenticator_grants,
--   restore_authenticator_standard_schema_usage,
--   restore_postgrest_db_schemas_setting, fix_tokens_timezone_expenses_realtime
-- The school app does not use Supabase migrations (its data lives in its own
-- Postgres), so clearing these leaves no clinicOS trace. Pure history rows —
-- deleting them changes no schema, no data, no storage, no auth.
--
-- Optional: comment this out if you would rather keep the log.
delete from supabase_migrations.schema_migrations
 where name in (
   'create_clinicos_tables','auth_membership_rls_realtime','add_member_by_email',
   'fix_add_member_ambiguous_columns','add_visit_history_and_owner_email',
   'force_postgrest_schema_reload','restore_authenticator_schema_usage',
   'revert_speculative_authenticator_grants',
   'restore_authenticator_standard_schema_usage',
   'restore_postgrest_db_schemas_setting','fix_tokens_timezone_expenses_realtime'
 );

-- ------------------------------------------------------------- 2. VERIFY
select tablename from pg_tables
 where schemaname = 'public'
   and tablename in ('clinics','doctors','visits','clinic_members','expenses');
-- expect: 0 rows

select name as bucket, public, file_size_limit, created_at from storage.buckets;
-- expect: profile-photos | false | 5242880 | 2026-09-10 …

-- expect: files 14 | bytes 859453 | fingerprint b25aaab7b1a75a11c20cbda4264b6f33
select count(*) as files,
       sum((metadata->>'size')::bigint) as total_bytes,
       md5(string_agg(name || ':' || coalesce(metadata->>'size','0') || ':' || updated_at::text, '|' order by name)) as fingerprint
  from storage.objects;

-- expect: bucket_fingerprint 50875ab9e30f7b36e94ab187b018102c
select id, public, file_size_limit, created_at,
       md5(id||'|'||name||'|'||public::text||'|'||coalesce(file_size_limit::text,'')||'|'||created_at::text) as bucket_fingerprint
  from storage.buckets;

-- expect: 1 row, id bfff6b9f-b8ec-4a43-8619-9b9f641157b8
select id, email, created_at, last_sign_in_at from auth.users;

select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and proname like '%clinic%';      -- expect 0 rows

-- -------------------------------------------------------------------------
-- Rollback, if anything looks wrong afterwards: re-run
--   supabase/000_clinicos_full_schema.sql
--   supabase/seed_green_hospital.sql
-- on this project. The clinic row is preserved in the repo.
-- ===========================================================================
