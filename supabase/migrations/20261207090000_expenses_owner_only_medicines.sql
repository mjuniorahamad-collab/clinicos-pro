-- ============================================================================
-- 1. Expenses are the owner's business.
--    The select policy was `is_clinic_member`, which is true for a doctor as
--    well, so a doctor's account could read the clinic's expense book even
--    though the screen no longer asked for it. Reads now match writes.
-- ============================================================================

drop policy if exists expenses_select_member on public.expenses;
drop policy if exists expenses_select_owner on public.expenses;
create policy expenses_select_owner on public.expenses
  for select to authenticated using (public.is_clinic_owner(clinic_id));

-- ============================================================================
-- 2. Medicines dispensed in the clinic.
--
--    A clinic that hands medicines over the counter is billing a second thing
--    besides the consultation fee, and in India that second thing carries its
--    own rules (Schedule K, Drugs and Cosmetics Rules 1945): the batch, the
--    quantity and the date of supply must be recorded against the patient, and
--    for Schedule G/H/X drugs there must be a register entry per supply.
--
--    Stored on the visit itself, because the medicine and the visit are the
--    same event: the same consultation, the same day, the same patient.
--    `null`/empty means "no medicine charged" — never 0, so a clinic that does
--    not dispense shows nothing extra anywhere.
-- ============================================================================

alter table public.visits
  add column if not exists medicines jsonb not null default '[]'::jsonb,
  add column if not exists medicine_total integer not null default 0;

comment on column public.visits.medicines is
  'Medicines dispensed on this visit: [{name, qty, unit_price, batch}]. Schedule K record of supply.';
comment on column public.visits.medicine_total is
  'Sum of qty * unit_price at the time of supply. Patients pay fee + medicine_total.';

-- A clinic with no pharmacy never sets either column, so the report and the
-- bill can decide to show medicine lines only when there is something to show.
alter table public.visits
  drop constraint if exists visits_medicine_total_non_negative;
alter table public.visits
  add constraint visits_medicine_total_non_negative check (medicine_total >= 0);
