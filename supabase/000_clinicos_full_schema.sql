-- ===========================================================================
-- clinicOS Pro — canonical schema for a DEDICATED Supabase project
--
-- This project must be its own Supabase project. Never apply it to a project
-- that already holds another app's tables.
--
-- Covers: tables, RLS policies, membership helpers, RPCs, realtime publication,
-- the token uniqueness constraint, IST visit dates and the PostgREST schema
-- list. Mirrors supabase/migrations/* and is safe to re-run.
-- ===========================================================================

-- --------------------------------------------------------------- 1. tables
create table if not exists public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Aapka Clinic',
  address text default '',
  phone text default '',
  review_url text default '',
  owner_email text,
  created_at timestamptz not null default now()
);

-- Permanent patient identity: one row per person per clinic, UHID reused on
-- every visit. A phone number can hold a whole household via patient_no.
alter table public.clinics add column if not exists code text not null default '';
-- Patient-facing message language; the app UI itself stays English.
alter table public.clinics add column if not exists message_lang text not null default 'en';
alter table public.clinics drop constraint if exists clinics_message_lang_check;
alter table public.clinics add constraint clinics_message_lang_check check (message_lang in ('en', 'hi'));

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

-- A booked slot for a future visit. The token is raised only on arrival.
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete set null,
  doctor_id uuid references public.doctors(id) on delete set null,
  scheduled_date date not null,
  scheduled_time text not null default '',
  patient_name text not null default '',
  phone text not null default '',
  note text not null default '',
  status text not null default 'booked',
  visit_id uuid references public.visits(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointments_status_check check (status in ('booked', 'arrived', 'cancelled', 'no_show'))
);

create index if not exists appointments_clinic_date_idx
  on public.appointments (clinic_id, scheduled_date, scheduled_time);
create index if not exists appointments_doctor_date_idx
  on public.appointments (doctor_id, scheduled_date);
-- One doctor, one time, one appointment.
create unique index if not exists appointments_unique_slot
  on public.appointments (doctor_id, scheduled_date, scheduled_time)
  where status in ('booked', 'arrived');

-- Proof of send: one row per message handed to WhatsApp (insert-only log).
create table if not exists public.message_log (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete set null,
  visit_id uuid references public.visits(id) on delete set null,
  template text not null default '',
  lang text not null default 'en',
  phone text not null default '',
  body text not null default '',
  sent_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists message_log_clinic_idx on public.message_log (clinic_id, created_at desc);
create index if not exists message_log_patient_idx on public.message_log (patient_id, created_at desc);

create index if not exists patients_phone_idx on public.patients (clinic_id, phone_digits);
create index if not exists patients_name_idx on public.patients (clinic_id, lower(name));

create table if not exists public.doctors (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid references public.clinics(id) on delete cascade,
  name text not null,
  specialty text not null default 'General OPD',
  -- A printed prescription must carry the prescriber's recognised degrees and
  -- the registration number with the council that issued it:
  -- IMC (Professional Conduct) Regulations 2002, clauses 1.4.1, 3.7.2 and 7.13.
  qualification text not null default '',
  reg_no text default '',
  council text not null default '',
  -- Contact details, and the login account once an invite is accepted.
  email text not null default '',
  phone text not null default '',
  member_user_id uuid references auth.users(id) on delete set null,
  fee integer not null default 300,
  color text default 'bg-blue-600',
  active boolean default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz default now()
);

create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid references public.clinics(id) on delete cascade,
  doctor_id uuid references public.doctors(id) on delete set null,
  token integer not null default 1,
  patient_name text not null,
  phone text not null,
  age text default '-',
  gender text default '',
  slot text default 'Walk-in',
  status text not null default 'waiting',
  fee integer not null default 300,
  payment_mode text default 'Pending',
  paid boolean default false,
  bp text default '',
  temp text default '',
  weight text default '',
  spo2 text default '',
  address text not null default '',
  abha_id text not null default '',
  guardian_name text not null default '',
  guardian_relation text not null default '',
  guardian_phone text not null default '',
  guardian_id_seen boolean not null default false,
  patient_id uuid references public.patients(id) on delete set null,
  patient_no integer,
  notes text default '',
  -- SOAP: Subjective (complaint) -> Objective (vitals) -> Assessment (diagnosis)
  -- -> Plan (rx, labs, follow-up). Allergies is its own column because a blank
  -- must not be read as "no allergies" when it means "not asked".
  chief_complaint text not null default '',
  diagnosis text not null default '',
  allergies text not null default '',
  follow_up_date date,
  rx jsonb default '[]'::jsonb,
  labs jsonb default '[]'::jsonb,
  history jsonb default '[]'::jsonb,
  -- Medicines dispensed in the clinic ([{name, qty, unit_price, batch}]).
  -- Schedule K record of supply; empty means the clinic does not dispense.
  medicines jsonb not null default '[]'::jsonb,
  medicine_total integer not null default 0,
  follow_up text default '',
  visit_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  created_at timestamptz not null default now(),
  updated_at timestamptz default now()
);

create table if not exists public.clinic_members (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid not null,
  role text not null default 'staff',
  created_at timestamptz not null default now(),
  primary key (clinic_id, user_id)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  title text not null,
  amount integer not null check (amount >= 0),
  category text not null default 'Clinic',
  expense_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.clinics        enable row level security;
alter table public.doctors        enable row level security;
alter table public.visits         enable row level security;
alter table public.clinic_members enable row level security;
alter table public.expenses       enable row level security;

-- -------------------------------------------------------------- 2. helpers
create or replace function public.is_clinic_member(p_clinic uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.clinic_members m where m.clinic_id = p_clinic and m.user_id = auth.uid());
$$;

create or replace function public.is_clinic_owner(p_clinic uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.clinic_members m where m.clinic_id = p_clinic and m.user_id = auth.uid() and m.role = 'owner');
$$;

grant execute on function public.is_clinic_member(uuid) to authenticated;
grant execute on function public.is_clinic_owner(uuid) to authenticated;

-- ------------------------------------------------------------- 3. policies
drop policy if exists clinics_select_member on public.clinics;
create policy clinics_select_member on public.clinics for select to authenticated using (public.is_clinic_member(id));

drop policy if exists clinics_update_owner on public.clinics;
create policy clinics_update_owner on public.clinics for update to authenticated using (public.is_clinic_owner(id)) with check (public.is_clinic_owner(id));

drop policy if exists clinic_members_select on public.clinic_members;
create policy clinic_members_select on public.clinic_members for select to authenticated using (user_id = auth.uid() or public.is_clinic_member(clinic_id));

drop policy if exists clinic_members_insert_owner on public.clinic_members;
create policy clinic_members_insert_owner on public.clinic_members for insert to authenticated with check (public.is_clinic_owner(clinic_id));

drop policy if exists clinic_members_delete_owner on public.clinic_members;
create policy clinic_members_delete_owner on public.clinic_members for delete to authenticated using (public.is_clinic_owner(clinic_id) and user_id <> auth.uid());

alter table public.appointments enable row level security;
drop policy if exists appointments_rw_member on public.appointments;
create policy appointments_rw_member on public.appointments for all to authenticated
  using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));
drop trigger if exists appointments_touch_updated_at on public.appointments;
create trigger appointments_touch_updated_at before update on public.appointments
  for each row execute function public.touch_updated_at();

alter table public.message_log enable row level security;
drop policy if exists message_log_read_member on public.message_log;
create policy message_log_read_member on public.message_log for select to authenticated
  using (public.is_clinic_member(clinic_id));
-- Insert-only: a log that can be edited is not a log.
drop policy if exists message_log_insert_member on public.message_log;
create policy message_log_insert_member on public.message_log for insert to authenticated
  with check (public.is_clinic_member(clinic_id));
grant select, insert on public.message_log to authenticated;
revoke update, delete on public.message_log from authenticated;

alter table public.patients enable row level security;
drop policy if exists patients_rw_member on public.patients;
create policy patients_rw_member on public.patients for all to authenticated using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));

drop trigger if exists patients_touch_updated_at on public.patients;
create trigger patients_touch_updated_at before update on public.patients
  for each row execute function public.touch_updated_at();

drop policy if exists doctors_rw_member on public.doctors;
create policy doctors_rw_member on public.doctors for all to authenticated using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));

drop policy if exists visits_rw_member on public.visits;
create policy visits_rw_member on public.visits for all to authenticated using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));

-- Owner only: a doctor's account must not read the clinic's expense book.
drop policy if exists expenses_select_member on public.expenses;
drop policy if exists expenses_select_owner on public.expenses;
create policy expenses_select_owner on public.expenses for select to authenticated using (public.is_clinic_owner(clinic_id));

drop policy if exists expenses_write_owner on public.expenses;
create policy expenses_write_owner on public.expenses for all to authenticated using (public.is_clinic_owner(clinic_id)) with check (public.is_clinic_owner(clinic_id));

revoke all on public.clinics, public.doctors, public.visits, public.clinic_members, public.expenses from anon, authenticated;
-- Owner edits the clinic profile (Settings -> Save Clinic Profile) and
-- createClinic() backfills review_url/owner_email, so UPDATE is required here;
-- the clinics_update_owner policy keeps it owner-only.
grant select, update on public.clinics to authenticated;
grant all on public.doctors, public.visits to authenticated;
grant select, insert, delete on public.clinic_members to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;

-- ----------------------------------------------------------------- 4. RPCs
create or replace function public.create_clinic_for_current_user(
  p_name text, p_address text default null, p_phone text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_clinic uuid;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Clinic name is required' using errcode = '22023'; end if;
  insert into public.clinics (name, address, phone)
  values (trim(p_name), coalesce(trim(p_address), ''), coalesce(trim(p_phone), ''))
  returning id into v_clinic;
  insert into public.clinic_members (clinic_id, user_id, role) values (v_clinic, v_uid, 'owner');
  return v_clinic;
end $$;

-- ------------------------------------------------------- patient identity
create or replace function public.clinic_uhid_code(p_clinic uuid)
returns text language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare v_code text; v_name text;
begin
  select nullif(trim(c.code), '') into v_code from public.clinics c where c.id = p_clinic;
  if v_code is not null then return upper(v_code); end if;
  select c.name into v_name from public.clinics c where c.id = p_clinic;
  -- "Green Hospital" -> GH, "City Care Clinic" -> CC, else the first two letters.
  v_code := upper(coalesce(
    (regexp_match(coalesce(v_name, ''), '^\s*(\w)\w*\s+(\w)'))[1] ||
    (regexp_match(coalesce(v_name, ''), '^\s*(\w)\w*\s+(\w)'))[2],
    left(regexp_replace(coalesce(v_name, ''), '[^A-Za-z]', '', 'g'), 2)
  ));
  if coalesce(v_code, '') = '' then v_code := 'CL'; end if;
  return v_code;
end $$;

create or replace function public.patient_next_no(p_clinic uuid, p_phone_digits text)
returns integer language sql stable security definer set search_path = public, pg_temp
as $$
  select coalesce(max(p.patient_no), 0) + 1
    from public.patients p
   where p.clinic_id = p_clinic and p.phone_digits = p_phone_digits;
$$;

create or replace function public.patient_next_uhid(p_clinic uuid)
returns text language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare v_code text := public.clinic_uhid_code(p_clinic); v_n integer;
begin
  select coalesce(max(case when p.uhid ~ ('^' || v_code || '-[0-9]+$')
                           then nullif(regexp_replace(p.uhid, '^.*-', ''), '')::integer
                           else 0 end), 0) + 1
    into v_n
    from public.patients p where p.clinic_id = p_clinic;
  return v_code || '-' || lpad(v_n::text, 4, '0');
end $$;

create or replace function public.ensure_patient(
  p_clinic uuid, p_name text, p_phone text, p_age text default '', p_gender text default '',
  p_address text default '', p_abha text default '', p_guardian_name text default '',
  p_guardian_relation text default '', p_guardian_phone text default '',
  p_new_patient boolean default false)
returns public.patients language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_row public.patients;
        v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
        v_no integer; v_uhid text;
begin
  if not public.is_clinic_member(p_clinic) then
    raise exception 'You do not have access to this clinic' using errcode = '42501';
  end if;
  if v_digits = '' then return null; end if;

  if not coalesce(p_new_patient, false) then
    select * into v_row from public.patients p
     where p.clinic_id = p_clinic and p.phone_digits = v_digits and p.patient_no = 1 limit 1;
    if v_row.id is not null then
      -- Fill blanks only: a returning patient is never overwritten by today's typing.
      update public.patients p set
        name = coalesce(nullif(trim(p_name), ''), p.name),
        age = coalesce(nullif(trim(p_age), ''), p.age),
        gender = coalesce(nullif(trim(p_gender), ''), p.gender),
        address = coalesce(nullif(trim(p_address), ''), p.address),
        abha_id = coalesce(nullif(trim(p_abha), ''), p.abha_id),
        guardian_name = coalesce(nullif(trim(p_guardian_name), ''), p.guardian_name),
        guardian_relation = coalesce(nullif(trim(p_guardian_relation), ''), p.guardian_relation),
        guardian_phone = coalesce(nullif(trim(p_guardian_phone), ''), p.guardian_phone),
        phone = coalesce(nullif(trim(p_phone), ''), p.phone),
        updated_at = now()
      where p.id = v_row.id
      returning * into v_row;
      return v_row;
    end if;
  end if;

  v_no := public.patient_next_no(p_clinic, v_digits);
  v_uhid := public.patient_next_uhid(p_clinic);

  insert into public.patients (clinic_id, uhid, phone_digits, patient_no, name, age, gender,
                               phone, address, abha_id, guardian_name, guardian_relation, guardian_phone)
  values (p_clinic, v_uhid, v_digits, v_no, coalesce(trim(p_name), ''), coalesce(trim(p_age), ''),
          coalesce(trim(p_gender), ''), coalesce(trim(p_phone), ''), coalesce(trim(p_address), ''),
          coalesce(trim(p_abha), ''), coalesce(trim(p_guardian_name), ''),
          coalesce(trim(p_guardian_relation), ''), coalesce(trim(p_guardian_phone), ''))
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.search_patients(p_clinic uuid, p_term text, p_limit integer default 8)
returns setof public.patients language sql stable security definer set search_path = public, pg_temp
as $$
  select p.* from public.patients p
   where public.is_clinic_member(p_clinic)
     and p.clinic_id = p_clinic
     and coalesce(trim(p_term), '') <> ''
     and (p.phone_digits like '%' || regexp_replace(p_term, '\D', '', 'g') || '%'
          or lower(p.name) like '%' || lower(trim(p_term)) || '%'
          or upper(p.uhid) = upper(trim(p_term)))
   order by p.updated_at desc
   limit greatest(1, least(coalesce(p_limit, 8), 25));
$$;

create or replace function public.register_visit(
  p_clinic uuid, p_doctor uuid, p_patient text, p_phone text,
  p_age text default '-', p_gender text default '', p_slot text default 'Walk-in',
  p_address text default '', p_abha text default '',
  p_guardian_name text default '', p_guardian_relation text default '',
  p_guardian_phone text default '', p_guardian_id_seen boolean default false,
  p_patient_id uuid default null, p_patient_no integer default null)
returns public.visits
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_fee integer; v_token integer; v_row public.visits; v_try integer;
  v_date date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.is_clinic_member(p_clinic) then
    raise exception 'You do not have access to this clinic' using errcode = '42501';
  end if;
  if coalesce(trim(p_patient), '') = '' or coalesce(trim(p_phone), '') = '' then
    raise exception 'Patient name and phone are required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.doctors d where d.id = p_doctor and d.clinic_id = p_clinic and coalesce(d.active, true)) then
    raise exception 'Doctor not found in this clinic' using errcode = '22023';
  end if;
  select d.fee into v_fee from public.doctors d where d.id = p_doctor;
  v_fee := coalesce(v_fee, 0);
  for v_try in 1..20 loop
    select coalesce(max(v.token), 0) + 1 into v_token
      from public.visits v
     where v.clinic_id = p_clinic and v.doctor_id = p_doctor and v.visit_date = v_date;
    begin
      insert into public.visits (clinic_id, doctor_id, token, patient_name, phone, age, gender, slot,
                                 address, abha_id, guardian_name, guardian_relation, guardian_phone,
                                 guardian_id_seen, patient_id, patient_no, status, fee, payment_mode,
                                 paid, visit_date)
      values (p_clinic, p_doctor, v_token, trim(p_patient), trim(p_phone),
              coalesce(nullif(trim(p_age), ''), '-'),
              -- No default: an unrecorded gender stays empty rather than becoming 'M'.
              nullif(trim(p_gender), ''),
              coalesce(nullif(trim(p_slot), ''), 'Walk-in'),
              coalesce(trim(p_address), ''), coalesce(trim(p_abha), ''),
              coalesce(trim(p_guardian_name), ''), coalesce(trim(p_guardian_relation), ''),
              coalesce(trim(p_guardian_phone), ''), coalesce(p_guardian_id_seen, false),
              p_patient_id, p_patient_no,
              'waiting', v_fee, 'Pending', false, v_date)
      returning * into v_row;
      return v_row;
    exception when unique_violation then null;
    end;
  end loop;
  raise exception 'Could not allocate a token. Please try again.';
end $$;

create or replace function public.add_clinic_member_by_email(p_clinic uuid, p_email text, p_role text default 'staff')
returns table (member_user_id uuid, member_email text, member_role text)
language plpgsql security definer set search_path = public, auth, pg_temp
as $$
declare v_uid uuid;
begin
  if not public.is_clinic_owner(p_clinic) then
    raise exception 'Only the clinic owner can add staff' using errcode = '42501';
  end if;
  select u.id into v_uid from auth.users u where lower(u.email) = lower(trim(p_email));
  if v_uid is null then
    raise exception 'No account exists for this email. Ask the staff member to sign up first.' using errcode = '22023';
  end if;
  insert into public.clinic_members (clinic_id, user_id, role)
  values (p_clinic, v_uid, coalesce(nullif(trim(p_role), ''), 'staff'))
  on conflict (clinic_id, user_id) do update set role = excluded.role;
  return query
    select cm.user_id, u.email::text, cm.role
      from public.clinic_members cm join auth.users u on u.id = cm.user_id
     where cm.clinic_id = p_clinic and cm.user_id = v_uid;
end $$;

create or replace function public.list_clinic_members(p_clinic uuid)
returns table (member_user_id uuid, member_email text, member_role text, member_since timestamptz)
language sql stable security definer set search_path = public, auth, pg_temp as $$
  select cm.user_id, u.email::text, cm.role, cm.created_at
  from public.clinic_members cm join auth.users u on u.id = cm.user_id
  where cm.clinic_id = p_clinic and public.is_clinic_member(p_clinic)
  order by cm.created_at;
$$;

revoke all on function public.create_clinic_for_current_user(text, text, text) from public;
revoke all on function public.register_visit(uuid, uuid, text, text, text, text, text, text, text, text, text, text, boolean, uuid, integer) from public;
revoke all on function public.ensure_patient(uuid, text, text, text, text, text, text, text, text, text, boolean) from public;
revoke all on function public.search_patients(uuid, text, integer) from public;
revoke all on function public.add_clinic_member_by_email(uuid, text, text) from public;
revoke all on function public.list_clinic_members(uuid) from public;

grant execute on function public.create_clinic_for_current_user(text, text, text) to authenticated;
grant execute on function public.register_visit(uuid, uuid, text, text, text, text, text, text, text, text, text, text, boolean, uuid, integer) to authenticated;
grant execute on function public.ensure_patient(uuid, text, text, text, text, text, text, text, text, text, boolean) to authenticated;
grant execute on function public.search_patients(uuid, text, integer) to authenticated;
grant execute on function public.add_clinic_member_by_email(uuid, text, text) to authenticated;
grant execute on function public.list_clinic_members(uuid) to authenticated;

-- ------------------------------------------------- 5. triggers & integrity
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists visits_touch_updated_at on public.visits;
create trigger visits_touch_updated_at before update on public.visits
  for each row execute function public.touch_updated_at();

drop trigger if exists doctors_touch_updated_at on public.doctors;
create trigger doctors_touch_updated_at before update on public.doctors
  for each row execute function public.touch_updated_at();

create or replace function public.guard_doctor_delete()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.visits v where v.doctor_id = old.id) then
    raise exception 'This doctor has past patients and cannot be deleted. Transfer them first.' using errcode = '23503';
  end if;
  return old;
end $$;

drop trigger if exists doctors_block_delete_with_visits on public.doctors;
create trigger doctors_block_delete_with_visits before delete on public.doctors
  for each row execute function public.guard_doctor_delete();

-- ------------------------------------------------------------- 6. indexes
create index if not exists doctors_clinic_idx on public.doctors (clinic_id);
create index if not exists clinic_members_user_idx on public.clinic_members (user_id);
create index if not exists visits_clinic_date_idx on public.visits (clinic_id, visit_date);
create index if not exists visits_doctor_idx on public.visits (doctor_id, visit_date);
create index if not exists visits_follow_up_idx on public.visits (clinic_id, follow_up) where follow_up <> '';
create index if not exists expenses_clinic_date_idx on public.expenses (clinic_id, expense_date);

-- Repeating token numbers were possible before this constraint existed.
create unique index if not exists visits_token_unique_idx
  on public.visits (clinic_id, doctor_id, visit_date, token);

-- ------------------------------------------------------------ 7. realtime
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;

do $$
declare t text;
begin
  foreach t in array array['clinics','doctors','visits','clinic_members','expenses'] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

alter table public.clinics        replica identity full;
alter table public.doctors        replica identity full;
alter table public.visits         replica identity full;
alter table public.clinic_members replica identity full;
alter table public.expenses       replica identity full;

-- ------------------------------------------------ 8. PostgREST schema list
alter role authenticator set pgrst.db_schemas = 'public, storage, graphql_public';
grant usage on schema storage to authenticator;
notify pgrst, 'reload config';
