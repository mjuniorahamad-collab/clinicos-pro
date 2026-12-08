-- Guardian details for minor patients.
--
-- A child cannot consent to treatment in India. The legal age of majority is 18
-- (Indian Majority Act, 1875); IMC (Professional Conduct) Regulations 2002
-- clause 7.16 requires the parent's or guardian's consent in writing before a
-- procedure on a minor, and the NMC Telemedicine Practice Guidelines (2020)
-- §1.6/§3.2.3 require that a minor be accompanied by an identified adult whose
-- identity is ascertained *and documented*.
--
-- Practical reading used here:
--   under 12  → cannot consent at all, guardian consent is the only consent;
--   12 to 17  → may consent to examination, not to a procedure;
--   18 and over → their own consent.
--
-- The OPD token therefore needs somewhere to keep who brought the child, in what
-- capacity, and whether their ID was seen. Nothing is mandatory — the front desk
-- is never blocked — but the record can no longer be silently missing.

alter table public.visits
  add column if not exists guardian_name text not null default '',
  add column if not exists guardian_relation text not null default '',
  add column if not exists guardian_phone text not null default '',
  add column if not exists guardian_id_seen boolean not null default false;

comment on column public.visits.guardian_name is
  'Parent / adult sibling / legally appointed guardian accompanying a patient under 18.';
comment on column public.visits.guardian_relation is
  'Relationship of the guardian to the minor, e.g. Mother, Father, Legal guardian.';
comment on column public.visits.guardian_phone is
  'Guardian contact number, often different from the patient''s own number.';
comment on column public.visits.guardian_id_seen is
  'True when the guardian''s identity was checked at the desk (NMC telemedicine §1.6).';

-- The 9-argument signature is replaced by one that also carries the guardian.
drop function if exists public.register_visit(uuid, uuid, text, text, text, text, text, text, text);

create or replace function public.register_visit(
  p_clinic   uuid,
  p_doctor   uuid,
  p_patient  text,
  p_phone    text,
  p_age      text default '-',
  p_gender   text default '',
  p_slot     text default 'Walk-in',
  p_address  text default '',
  p_abha     text default '',
  p_guardian_name     text default '',
  p_guardian_relation text default '',
  p_guardian_phone    text default '',
  p_guardian_id_seen  boolean default false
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
        address, abha_id, guardian_name, guardian_relation, guardian_phone,
        guardian_id_seen, status, fee, payment_mode, paid, visit_date
      ) values (
        p_clinic, p_doctor, v_token, trim(p_patient), trim(p_phone),
        coalesce(nullif(trim(p_age), ''), '-'),
        -- No default: an unrecorded gender stays empty rather than becoming 'M'.
        nullif(trim(p_gender), ''),
        coalesce(nullif(trim(p_slot), ''), 'Walk-in'),
        coalesce(trim(p_address), ''),
        coalesce(trim(p_abha), ''),
        coalesce(trim(p_guardian_name), ''),
        coalesce(trim(p_guardian_relation), ''),
        coalesce(trim(p_guardian_phone), ''),
        coalesce(p_guardian_id_seen, false),
        'waiting', v_fee, 'Pending', false, v_date
      )
      returning * into v_row;
      return v_row;
    exception when unique_violation then
      null;
    end;
  end loop;

  raise exception 'Could not allocate a token, please try again';
end;
$$;

revoke all on function public.register_visit(uuid, uuid, text, text, text, text, text, text, text, text, text, text, boolean) from public;
grant execute on function public.register_visit(uuid, uuid, text, text, text, text, text, text, text, text, text, text, boolean) to authenticated;
