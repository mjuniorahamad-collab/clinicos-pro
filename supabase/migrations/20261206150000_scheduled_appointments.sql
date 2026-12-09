-- Scheduled appointments.
--
-- "Slot" until now was a label on a walk-in token: it said 11:00 AM but nothing
-- reserved 11:00 AM, and the patient was still token #7 behind six other people.
-- A clinic that wants to plan tomorrow needs a diary, not a token queue.
--
-- This adds a real appointment record:
--   scheduled_date  the day the patient is expected
--   scheduled_time  the time they were given (24h text, IST)
--   status          booked → arrived (converted to a token) / cancelled / no_show
--
-- It deliberately does NOT touch the token counters. The token is still issued
-- the day the patient actually arrives, which is how OPD works in practice and
-- keeps register_visit untouched.

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete set null,
  doctor_id uuid references public.doctors(id) on delete set null,
  scheduled_date date not null,
  /** "09:30" in clinic local time (IST). */
  scheduled_time text not null default '',
  patient_name text not null default '',
  phone text not null default '',
  note text not null default '',
  status text not null default 'booked',
  /** The visit raised when the patient actually turned up. */
  visit_id uuid references public.visits(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointments_status_check check (status in ('booked', 'arrived', 'cancelled', 'no_show'))
);

comment on table public.appointments is
  'A booked slot for a future or same-day visit. A token is raised only when the patient arrives.';

create index if not exists appointments_clinic_date_idx
  on public.appointments (clinic_id, scheduled_date, scheduled_time);
create index if not exists appointments_doctor_date_idx
  on public.appointments (doctor_id, scheduled_date);

-- No double booking: one doctor, one time, one appointment.
create unique index if not exists appointments_unique_slot
  on public.appointments (doctor_id, scheduled_date, scheduled_time)
  where status in ('booked', 'arrived');

/* ------------------------------------------------------------------- RLS */
alter table public.appointments enable row level security;

drop policy if exists appointments_rw_member on public.appointments;
create policy appointments_rw_member on public.appointments
  for all to authenticated
  using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

drop trigger if exists appointments_touch_updated_at on public.appointments;
create trigger appointments_touch_updated_at before update on public.appointments
  for each row execute function public.touch_updated_at();
