-- Auth, per-clinic membership, RLS lockdown and realtime for ClinicOS Pro.
-- Applied to the dedicated clinicOS project (dntddhvtoqlqkclyfngi).
create extension if not exists pgcrypto;

create table if not exists public.clinic_members (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  clinic_id  uuid        not null references public.clinics (id) on delete cascade,
  role       text        not null default 'staff' check (role in ('owner','doctor','reception','staff')),
  created_at timestamptz not null default now(),
  primary key (user_id, clinic_id)
);
create index if not exists clinic_members_clinic_idx on public.clinic_members (clinic_id);

create or replace function public.is_clinic_member(p_clinic uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.clinic_members m where m.clinic_id = p_clinic and m.user_id = auth.uid());
$$;

create or replace function public.is_clinic_owner(p_clinic uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.clinic_members m where m.clinic_id = p_clinic and m.user_id = auth.uid() and m.role = 'owner');
$$;

alter table public.clinics        enable row level security;
alter table public.doctors        enable row level security;
alter table public.visits         enable row level security;
alter table public.clinic_members enable row level security;

create policy clinics_select_member on public.clinics for select to authenticated using (public.is_clinic_member(id));
create policy clinics_update_owner  on public.clinics for update to authenticated using (public.is_clinic_owner(id)) with check (public.is_clinic_owner(id));
create policy doctors_rw_member     on public.doctors for all to authenticated using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));
create policy visits_rw_member      on public.visits  for all to authenticated using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));
create policy members_select        on public.clinic_members for select to authenticated using (user_id = auth.uid() or public.is_clinic_member(clinic_id));
create policy members_insert_owner  on public.clinic_members for insert to authenticated with check (public.is_clinic_owner(clinic_id));
create policy members_delete_owner  on public.clinic_members for delete to authenticated using (public.is_clinic_owner(clinic_id) and user_id <> auth.uid());

-- anon loses every table grant: reads/writes now require a session.
revoke all on public.clinics        from anon, authenticated;
revoke all on public.doctors        from anon, authenticated;
revoke all on public.visits         from anon, authenticated;
revoke all on public.clinic_members from anon, authenticated;
grant select, update                 on public.clinics        to authenticated;
grant select, insert, update, delete on public.doctors        to authenticated;
grant select, insert, update, delete on public.visits         to authenticated;
grant select, insert, delete         on public.clinic_members to authenticated;

create or replace function public.create_clinic_for_current_user(p_name text, p_address text default null, p_phone text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_clinic uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to create a clinic' using errcode = '42501';
  end if;
  insert into public.clinics (name, address, phone)
  values (coalesce(nullif(trim(p_name), ''), 'My Clinic'), coalesce(nullif(trim(p_address), ''), ''), coalesce(nullif(trim(p_phone), ''), ''))
  returning id into v_clinic;
  insert into public.clinic_members (user_id, clinic_id, role) values (auth.uid(), v_clinic, 'owner');
  insert into public.doctors (clinic_id, name, specialty, reg_no, fee, color) values
    (v_clinic, 'Dr. A. Sharma', 'General Medicine', '', 300, 'bg-blue-600'),
    (v_clinic, 'Dr. P. Verma',  'Pediatrics',       '', 350, 'bg-emerald-600'),
    (v_clinic, 'Dr. S. Khan',   'Orthopedics',      '', 400, 'bg-violet-600');
  return v_clinic;
end;
$$;
revoke all on function public.create_clinic_for_current_user(text, text, text) from public;
grant execute on function public.create_clinic_for_current_user(text, text, text) to authenticated;

create unique index if not exists visits_token_per_day_idx on public.visits (clinic_id, doctor_id, visit_date, token);
create index if not exists visits_queue_idx  on public.visits (clinic_id, visit_date, status);
create index if not exists visits_doctor_idx on public.visits (doctor_id, visit_date);

create or replace function public.register_visit(p_clinic uuid, p_doctor uuid, p_patient text, p_phone text, p_age text default '-', p_gender text default 'M', p_slot text default 'Walk-in')
returns public.visits language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fee integer; v_token integer; v_row public.visits; v_try integer;
begin
  if not public.is_clinic_member(p_clinic) then
    raise exception 'You do not have access to this clinic' using errcode = '42501';
  end if;
  if coalesce(trim(p_patient), '') = '' or coalesce(trim(p_phone), '') = '' then
    raise exception 'Patient name and phone are required' using errcode = '22023';
  end if;
  select d.fee into v_fee from public.doctors d where d.id = p_doctor and d.clinic_id = p_clinic and d.active;
  if v_fee is null then
    raise exception 'Doctor not found in this clinic' using errcode = '22023';
  end if;
  for v_try in 1..8 loop
    select coalesce(max(v.token), 0) + 1 into v_token from public.visits v
      where v.clinic_id = p_clinic and v.doctor_id = p_doctor and v.visit_date = current_date;
    begin
      insert into public.visits (clinic_id, doctor_id, token, patient_name, phone, age, gender, slot, status, fee, payment_mode, paid)
      values (p_clinic, p_doctor, v_token, trim(p_patient), trim(p_phone), coalesce(nullif(trim(p_age), ''), '-'), coalesce(nullif(trim(p_gender), ''), 'M'), coalesce(nullif(trim(p_slot), ''), 'Walk-in'), 'waiting', v_fee, 'Pending', false)
      returning * into v_row;
      return v_row;
    exception when unique_violation then null;
    end;
  end loop;
  raise exception 'Could not allocate a token, please try again';
end;
$$;
revoke all on function public.register_visit(uuid, uuid, text, text, text, text, text) from public;
grant execute on function public.register_visit(uuid, uuid, text, text, text, text, text) to authenticated;

alter table public.visits  replica identity full;
alter table public.doctors replica identity full;
alter table public.clinics replica identity full;

do $$
declare t text;
begin
  foreach t in array array['visits','doctors','clinics'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;

alter table public.visits  add column if not exists updated_at timestamptz not null default now();
alter table public.doctors add column if not exists updated_at timestamptz not null default now();

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end;
$$;

drop trigger if exists visits_touch_updated_at on public.visits;
create trigger visits_touch_updated_at before update on public.visits for each row execute function public.touch_updated_at();
drop trigger if exists doctors_touch_updated_at on public.doctors;
create trigger doctors_touch_updated_at before update on public.doctors for each row execute function public.touch_updated_at();
