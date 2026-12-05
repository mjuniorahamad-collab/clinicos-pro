-- ===========================================================================
-- A doctor record must hold what a legally valid prescription needs.
--
-- IMC (Professional Conduct, Etiquette and Ethics) Regulations, 2002:
--   cl. 1.4.1  the registration number must appear on every prescription,
--              certificate and money receipt
--   cl. 3.7.2  the physician's name and designation in full, with
--              registration particulars, on the prescription letterhead
--   cl. 7.13   the letterhead carries name, recognised degrees, speciality and
--              the registration number *including the council's name*
--
-- The table had `reg_no` but nowhere to put the degrees or the council, so a
-- printed prescription could not satisfy 3.7.2 or 7.13.
-- ===========================================================================

alter table public.doctors
  add column if not exists qualification text not null default '',
  add column if not exists council text not null default '';

comment on column public.doctors.qualification is
  'Degrees after the name, e.g. MBBS, MD (General Medicine). IMC 2002 cl. 3.7.2.';
comment on column public.doctors.council is
  'State Medical Council that issued the registration, e.g. UP Medical Council. IMC 2002 cl. 7.13.';
