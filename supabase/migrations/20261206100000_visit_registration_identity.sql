-- Registration identity fields on the token (OPD) record.
--
-- DGHS Hospital Manual (April 2025) requires reception to register a patient
-- with at least three identifiers out of: name, age/gender, ABHA number,
-- address, phone. Until now a token only carried name, phone and age, and the
-- RPC quietly invented the gender ('M') when the clerk had not picked one.
--
-- This migration:
--   1. adds address and ABHA number to public.visits;
--   2. stops the gender column from defaulting to 'M';
--   3. replaces register_visit so it accepts the new fields and never invents
--      a gender the receptionist did not choose.

alter table public.visits add column if not exists address text not null default '';
alter table public.visits add column if not exists abha_id text not null default '';

comment on column public.visits.address is 'Postal address captured at registration; optional at token stage, required for medico-legal records.';
comment on column public.visits.abha_id is 'ABHA (Ayushman Bharat Health Account) number, optional.';

alter table public.visits alter column gender set default '';

-- The 7-argument signature is replaced by a 9-argument one; drop it first so
-- PostgREST never has to resolve an ambiguity between the two overloads.
drop function if exists public.register_visit(uuid, uuid, text, text, text, text, text);

create or replace function public.register_visit(
  p_clinic  uuid,
  p_doctor  uuid,
  p_patient text,
  p_phone   text,
  p_age     text default '-',
  p_gender  text default '',
  p_slot    text default 'Walk-in',
  p_address text default '',
  p_abha    text default ''
)
returns public.visits
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_fee   integer;
  v_token integer;
  v_row   public.visits;
  v_try   integer;
  v_date  date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.is_clinic_member(p_clinic) then
    raise exception 'You do not have access to this clinic' using errcode = '42501';
  end if;
  if coalesce(trim(p_patient), '') = '' or coalesce(trim(p_phone), '') = '' then
    raise exception 'Patient name and phone are required' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.doctors d
     where d.id = p_doctor and d.clinic_id = p_clinic and coalesce(d.active, true)
  ) then
    raise exception 'Doctor not found in this clinic' using errcode = '22023';
  end if;

  -- Fee is read after the doctor check so a NULL fee cannot silently pass.
  select d.fee into v_fee from public.doctors d where d.id = p_doctor;
  v_fee := coalesce(v_fee, 0);

  for v_try in 1..20 loop
    select coalesce(max(v.token), 0) + 1 into v_token
      from public.visits v
     where v.clinic_id = p_clinic
       and v.doctor_id = p_doctor
       and v.visit_date = v_date;

    begin
      insert into public.visits (
        clinic_id, doctor_id, token, patient_name, phone, age, gender, slot,
        address, abha_id, status, fee, payment_mode, paid, visit_date
      ) values (
        p_clinic, p_doctor, v_token, trim(p_patient), trim(p_phone),
        coalesce(nullif(trim(p_age), ''), '-'),
        -- No default: an unrecorded gender stays empty rather than becoming 'M'.
        nullif(trim(p_gender), ''),
        coalesce(nullif(trim(p_slot), ''), 'Walk-in'),
        coalesce(trim(p_address), ''),
        coalesce(trim(p_abha), ''),
        'waiting', v_fee, 'Pending', false, v_date
      )
      returning * into v_row;
      return v_row;
    exception when unique_violation then
      -- Another device took this token in the same millisecond; retry.
      null;
    end;
  end loop;

  raise exception 'Could not allocate a token, please try again';
end;
$$;

revoke all on function public.register_visit(uuid, uuid, text, text, text, text, text, text, text) from public;
grant execute on function public.register_visit(uuid, uuid, text, text, text, text, text, text, text) to authenticated;
