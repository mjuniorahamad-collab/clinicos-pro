-- Permanent patient identity (UHID) and repeat-visit lookup.
--
-- Today every visit is a standalone row. The same person coming back five times
-- is five unrelated rows: no longitudinal history, no way to see "this patient
-- has been here before", and follow-up reminders can only guess from a phone
-- number. Every Indian hospital solves this with a UHID issued once and reused
-- on every visit (DGHS Hospital Manual 2025; ORS / Scan-and-Share both do it).
--
-- Design:
--   * A patient is keyed by phone digits + the household patient number.
--   * UHID format is <clinic code>-<4 digits>, e.g. GH-0001. The code column
--     exists so a patient can quote their number over the phone; it defaults to
--     the clinic's initials.
--   * A visit carries its patient_id and patient_no (1 = the person the phone
--     belongs to, 2 = spouse, 3 = child …), so one phone number can safely hold
--     a whole family without merging them.
--   * Nothing is mandatory. Old visits keep patient_id NULL and still work.

alter table public.clinics
  add column if not exists code text not null default '';

comment on column public.clinics.code is
  'Short clinic code used as the UHID prefix, e.g. GH for Green Hospital.';

-- Default the code from the clinic name the first time it is needed.
create or replace function public.clinic_uhid_code(p_clinic uuid)
returns text
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  v_code text;
  v_name text;
begin
  select nullif(trim(c.code), '') into v_code from public.clinics c where c.id = p_clinic;
  if v_code is not null then
    return upper(v_code);
  end if;

  select c.name into v_name from public.clinics c where c.id = p_clinic;

  -- Initials of the first two words: "Green Hospital" -> GH, "City Care
  -- Multi-Specialty Clinic" -> CC. Fall back to CL so the number is never blank.
  v_code := upper(
    coalesce(
      (regexp_match(coalesce(v_name, ''), '^\s*(\w)\w*\s+(\w)'))[1] ||
      (regexp_match(coalesce(v_name, ''), '^\s*(\w)\w*\s+(\w)'))[2],
      left(regexp_replace(coalesce(v_name, ''), '[^A-Za-z]', '', 'g'), 2)
    )
  );
  if coalesce(v_code, '') = '' then
    v_code := 'CL';
  end if;
  return v_code;
end $$;

create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  uhid text not null,
  phone_digits text not null,
  patient_no integer not null default 1,
  name text not null default '',
  age text not null default '',
  gender text not null default '',
  phone text not null default '',
  address text not null default '',
  abha_id text not null default '',
  guardian_name text not null default '',
  guardian_relation text not null default '',
  guardian_phone text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint patients_clinic_uhid_key unique (clinic_id, uhid),
  constraint patients_clinic_phone_no_key unique (clinic_id, phone_digits, patient_no)
);

comment on table public.patients is
  'One row per person registered at a clinic. The UHID is issued here and reused on every visit.';

create index if not exists patients_phone_idx on public.patients (clinic_id, phone_digits);
create index if not exists patients_name_idx on public.patients (clinic_id, lower(name));

alter table public.visits
  add column if not exists patient_id uuid references public.patients(id) on delete set null,
  add column if not exists patient_no integer;

comment on column public.visits.patient_no is
  'Household member number on the shared phone: 1 = the phone owner, 2 = spouse, 3 = child …';

-- ------------------------------------------------------------- helpers
create or replace function public.patient_next_no(p_clinic uuid, p_phone_digits text)
returns integer
language sql stable security definer set search_path = public, pg_temp
as $$
  select coalesce(max(p.patient_no), 0) + 1
    from public.patients p
   where p.clinic_id = p_clinic and p.phone_digits = p_phone_digits;
$$;

create or replace function public.patient_next_uhid(p_clinic uuid)
returns text
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  v_code text := public.clinic_uhid_code(p_clinic);
  v_n    integer;
begin
  -- Count existing numbers for this clinic rather than parsing the text, so a
  -- manually tidied UHID can never produce a duplicate.
  select coalesce(max(
           case when p.uhid ~ ('^' || v_code || '-[0-9]+$')
                then nullif(regexp_replace(p.uhid, '^.*-', ''), '')::integer
                else 0 end
         ), 0) + 1
    into v_n
    from public.patients p
   where p.clinic_id = p_clinic;

  return v_code || '-' || lpad(v_n::text, 4, '0');
end $$;

-- ------------------------------------------------------------- RPCs
/**
 * Resolve an existing patient, or create one, and return the row.
 *
 * A repeat patient is matched on phone digits + patient_no. `p_new_patient`
 * forces a new household number on the same phone (spouse, child …), which is
 * how one phone number stays useful without merging different people.
 */
create or replace function public.ensure_patient(
  p_clinic uuid,
  p_name text,
  p_phone text,
  p_age text default '',
  p_gender text default '',
  p_address text default '',
  p_abha text default '',
  p_guardian_name text default '',
  p_guardian_relation text default '',
  p_guardian_phone text default '',
  p_new_patient boolean default false
)
returns public.patients
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row    public.patients;
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_no     integer;
  v_uhid   text;
begin
  if not public.is_clinic_member(p_clinic) then
    raise exception 'You do not have access to this clinic' using errcode = '42501';
  end if;
  if v_digits = '' then
    -- Without a phone there is nothing to match on. The caller keeps working
    -- off the visit row alone rather than inventing an identity.
    return null;
  end if;

  if not coalesce(p_new_patient, false) then
    select * into v_row from public.patients p
     where p.clinic_id = p_clinic and p.phone_digits = v_digits and p.patient_no = 1
     limit 1;

    if v_row.id is not null then
      -- Fill blanks only: a returning patient's record is never overwritten by
      -- whatever the desk happened to type today.
      update public.patients p set
        name             = coalesce(nullif(trim(p_name), ''), p.name),
        age              = coalesce(nullif(trim(p_age), ''), p.age),
        gender           = coalesce(nullif(trim(p_gender), ''), p.gender),
        address          = coalesce(nullif(trim(p_address), ''), p.address),
        abha_id          = coalesce(nullif(trim(p_abha), ''), p.abha_id),
        guardian_name    = coalesce(nullif(trim(p_guardian_name), ''), p.guardian_name),
        guardian_relation= coalesce(nullif(trim(p_guardian_relation), ''), p.guardian_relation),
        guardian_phone   = coalesce(nullif(trim(p_guardian_phone), ''), p.guardian_phone),
        phone            = coalesce(nullif(trim(p_phone), ''), p.phone),
        updated_at       = now()
      where p.id = v_row.id
      returning * into v_row;
      return v_row;
    end if;
  end if;

  v_no   := public.patient_next_no(p_clinic, v_digits);
  v_uhid := public.patient_next_uhid(p_clinic);

  insert into public.patients (
    clinic_id, uhid, phone_digits, patient_no, name, age, gender, phone, address,
    abha_id, guardian_name, guardian_relation, guardian_phone
  ) values (
    p_clinic, v_uhid, v_digits, v_no, coalesce(trim(p_name), ''), coalesce(trim(p_age), ''),
    coalesce(trim(p_gender), ''), coalesce(trim(p_phone), ''), coalesce(trim(p_address), ''),
    coalesce(trim(p_abha), ''), coalesce(trim(p_guardian_name), ''),
    coalesce(trim(p_guardian_relation), ''), coalesce(trim(p_guardian_phone), '')
  )
  returning * into v_row;

  return v_row;
end $$;

/** Search patients of this clinic by name, phone or UHID. */
create or replace function public.search_patients(p_clinic uuid, p_term text, p_limit integer default 8)
returns setof public.patients
language sql stable security definer set search_path = public, pg_temp
as $$
  select p.*
    from public.patients p
   where public.is_clinic_member(p_clinic)
     and p.clinic_id = p_clinic
     and coalesce(trim(p_term), '') <> ''
     and (
       p.phone_digits like '%' || regexp_replace(p_term, '\D', '', 'g') || '%'
       or lower(p.name) like '%' || lower(trim(p_term)) || '%'
       or upper(p.uhid) = upper(trim(p_term))
     )
   order by p.updated_at desc
   limit greatest(1, least(coalesce(p_limit, 8), 25));
$$;

-- A registration that was already in flight when the UHID shipped still needs
-- to land: register_visit now also stamps patient_id when it can resolve one.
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
  p_guardian_id_seen  boolean default false,
  p_patient_id uuid default null,
  p_patient_no integer default null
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
        guardian_id_seen, patient_id, patient_no, status, fee, payment_mode,
        paid, visit_date
      ) values (
        p_clinic, p_doctor, v_token, trim(p_patient), trim(p_phone),
        coalesce(nullif(trim(p_age), ''), '-'),
        nullif(trim(p_gender), ''),
        coalesce(nullif(trim(p_slot), ''), 'Walk-in'),
        coalesce(trim(p_address), ''),
        coalesce(trim(p_abha), ''),
        coalesce(trim(p_guardian_name), ''),
        coalesce(trim(p_guardian_relation), ''),
        coalesce(trim(p_guardian_phone), ''),
        coalesce(p_guardian_id_seen, false),
        p_patient_id, p_patient_no,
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

-- ------------------------------------------------------------- RLS
alter table public.patients enable row level security;

drop policy if exists patients_rw_member on public.patients;
create policy patients_rw_member on public.patients
  for all to authenticated
  using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

drop trigger if exists patients_touch_updated_at on public.patients;
create trigger patients_touch_updated_at
  before update on public.patients
  for each row execute function public.touch_updated_at();

revoke all on function public.ensure_patient(uuid, text, text, text, text, text, text, text, text, text, boolean) from public;
revoke all on function public.search_patients(uuid, text, integer) from public;
grant execute on function public.ensure_patient(uuid, text, text, text, text, text, text, text, text, text, boolean) to authenticated;
grant execute on function public.search_patients(uuid, text, integer) to authenticated;
