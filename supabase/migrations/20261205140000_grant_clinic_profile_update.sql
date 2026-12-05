-- ===========================================================================
-- Fix: the clinic owner could not save the clinic profile.
--
-- `clinics` was granted SELECT only. The app calls
--   db.from('clinics').update(...)            -- Settings -> Save Clinic Profile
--   db.from('clinics').update({ review_url, owner_email })   -- createClinic()
-- so every owner hit "permission denied for table clinics" — including the
-- review link shown on WhatsApp. RLS was already correct
-- (clinics_update_owner); the table GRANT was the missing half.
--
-- Verified on dntddhvtoqlqkclyfngi: owner UPDATE now succeeds, and a
-- non-member still cannot read or write the row.
-- ===========================================================================

grant select, update on public.clinics to authenticated;
