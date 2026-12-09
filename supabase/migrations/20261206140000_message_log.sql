-- Proof of send for patient messages.
--
-- The WhatsApp button opens wa.me in a new tab, so the app never learns whether
-- the message actually went out. The clinic still needs the answer to "did we
-- remind this patient?" — and a follow-up list that cannot say what was already
-- sent will either nag people twice or forget them.
--
-- This table records the intent: who was messaged, about what, in which
-- language, and the exact text. It is a log, not a delivery receipt.

create table if not exists public.message_log (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete set null,
  visit_id uuid references public.visits(id) on delete set null,
  /** Template id: token-issued, follow-up-due, payment-pending … */
  template text not null default '',
  /** en or hi — the language this particular message was written in. */
  lang text not null default 'en',
  phone text not null default '',
  /** The exact text handed to WhatsApp, so a dispute can be re-read. */
  body text not null default '',
  sent_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists message_log_clinic_idx on public.message_log (clinic_id, created_at desc);
create index if not exists message_log_patient_idx on public.message_log (patient_id, created_at desc);

comment on table public.message_log is
  'One row per message the desk handed to WhatsApp. Records intent and text, not delivery.';

/* ------------------------------------------------------------------- RLS */
alter table public.message_log enable row level security;

drop policy if exists message_log_read_member on public.message_log;
create policy message_log_read_member on public.message_log
  for select to authenticated
  using (public.is_clinic_member(clinic_id));

-- Deliberately insert-only: a log that can be edited is not a log.
drop policy if exists message_log_insert_member on public.message_log;
create policy message_log_insert_member on public.message_log
  for insert to authenticated
  with check (public.is_clinic_member(clinic_id));

grant select, insert on public.message_log to authenticated;
revoke update, delete on public.message_log from authenticated;
