-- ===========================================================================
-- A consultation needs more than vitals and a medicine list.
--
-- EMR encounter design converges on the SOAP shape: Subjective (complaint),
-- Objective (vitals, examination), Assessment (diagnosis), Plan (prescription,
-- investigations, follow-up). The visits table had Objective and Plan but
-- nowhere to record the complaint, the working diagnosis, known allergies, or
-- the date the patient should come back.
--
-- Allergies earn their own column because the alternative is a blank that reads
-- as "no allergies" when it actually means "nobody asked yet". The UI turns the
-- blank into an explicit prompt for that reason.
-- ===========================================================================

alter table public.visits
  add column if not exists chief_complaint text not null default '',
  add column if not exists diagnosis text not null default '',
  add column if not exists allergies text not null default '',
  add column if not exists follow_up_date date;

comment on column public.visits.chief_complaint is
  'Subjective: why the patient came in, in their own words.';
comment on column public.visits.diagnosis is
  'Assessment: the working diagnosis for this visit.';
comment on column public.visits.allergies is
  'Known drug allergies, or NKDA. Blank means not yet asked, which is not the same as none.';
comment on column public.visits.follow_up_date is
  'Date the patient should return, as opposed to the free-text advice in follow_up.';
