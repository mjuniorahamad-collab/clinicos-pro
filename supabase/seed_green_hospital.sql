-- ===========================================================================
-- clinicOS Pro — data backup taken from the OLD (mixed) project
-- project ref: ystbwwvoqojfmmbqopmm
-- taken: before migrating to the new dedicated project dntddhvtoqlqkclyfngi
--
-- Only clinicOS rows are captured here. Nothing else from the old project
-- (storage bucket, storage objects, other apps) is included or touched.
-- ===========================================================================

-- clinics (1 row)
insert into public.clinics (id, name, address, phone, review_url, owner_email, created_at)
values (
  '6814d4f0-1ef6-4042-b825-cefce48e1af7',
  'Green Hospital',
  'Near Police Station, Kandhla, Shamli (UP)',
  '8630822181',
  '',
  'm.juniorahamad@gmail.com',
  '2026-12-02 14:14:45.623606+00'
);

-- clinic_members (1 row) — memberships are re-created from auth.users by
-- create_clinic_for_current_user() on the new project, because user ids there
-- are new. Kept here for reference only.
--   user_id  bfff6b9f-b8ec-4a43-8619-9b9f641157b8
--   email    m.juniorahamad@gmail.com
--   role     owner
--   clinic   6814d4f0-1ef6-4042-b825-cefce48e1af7

-- doctors  (0 rows)
-- visits   (0 rows)
-- expenses (0 rows)
