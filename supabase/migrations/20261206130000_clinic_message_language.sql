-- Default language for patient-facing WhatsApp messages.
--
-- The app UI stays English; this only sets what the *patient* reads by default.
-- The receptionist can still send any single message in the other language, so
-- a clinic with mixed patients is not forced into one choice.

alter table public.clinics
  add column if not exists message_lang text not null default 'en';

alter table public.clinics
  drop constraint if exists clinics_message_lang_check;

alter table public.clinics
  add constraint clinics_message_lang_check check (message_lang in ('en', 'hi'));

comment on column public.clinics.message_lang is
  'Default language for patient WhatsApp messages: en or hi. Per-message override is allowed.';
