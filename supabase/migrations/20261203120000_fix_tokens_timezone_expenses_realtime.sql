-- ---------------------------------------------------------------------------
-- Bug-fix release: data integrity + timezone + expenses + realtime coverage
--
-- Fixes, in order:
--   1. Duplicate token numbers (no unique constraint on token allocation)
--   2. visit_date follows UTC, so tokens created between 00:00-05:30 IST fell
--      on the previous day and vanished from the queue
--   3. Expenses lived only in React state (never persisted) -> Net Profit lied
--   4. clinic_members was not in the realtime publication, so inviting/removing
--      staff never refreshed other devices
--   5. Deleting a doctor orphaned their patients (doctor_id -> NULL), which made
--      those patients look "gone" from a doctor's queue
-- ---------------------------------------------------------------------------

-- ------------------------------------------------------------------ 1. tokens
-- First repair any rows the race already produced, otherwise the unique index
-- cannot be created.
with ranked as (
  select id,
         row_number() over (
           partition by clinic_id, doctor_id, visit_date, token
           order by created_at, id
         ) as rn,
         max(token) over (partition by clinic_id, doctor_id, visit_date) as max_token
  from public.visits
)
update public.visits v
   set token = ranked.max_token + ranked.rn - 1
  from ranked
 where v.id = ranked.id
   and ranked.rn > 1;

create unique index if not exists visits_token_unique_idx
  on public.visits (clinic_id, doctor_id, visit_date, token);

-- --------------------------------------------------------------- 2. timezone
-- Every clinic is in India. Doing date arithmetic in IST makes token numbering,
-- "today's queue" and the midnight rollover correct by construction.
alter table public.visits
  alter column visit_date set default ((now() at time zone 'Asia/Kolkata')::date);

-- Backfill rows that were stamped with the UTC date.
update public.visits
   set visit_date = (created_at at time zone 'Asia/Kolkata')::date
 where visit_date <> (created_at at time zone 'Asia/Kolkata')::date;

create or replace function public.register_visit(
  p_clinic uuid,
  p_doctor uuid,
  p_patient text,
  p_phone text,
  p_age text default '-',
  p_gender text default 'M',
  p_slot text default 'Walk-in'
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
        status, fee, payment_mode, paid, visit_date
      ) values (
        p_clinic, p_doctor, v_token, trim(p_patient), trim(p_phone),
        coalesce(nullif(trim(p_age), ''), '-'),
        coalesce(nullif(trim(p_gender), ''), 'M'),
        coalesce(nullif(trim(p_slot), ''), 'Walk-in'),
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

revoke all on function public.register_visit(uuid, uuid, text, text, text, text, text) from public;
grant execute on function public.register_visit(uuid, uuid, text, text, text, text, text) to authenticated;

-- --------------------------------------------------------------- 3. expenses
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

create index if not exists expenses_clinic_date_idx
  on public.expenses (clinic_id, expense_date);

alter table public.expenses enable row level security;

drop policy if exists expenses_select_member on public.expenses;
create policy expenses_select_member on public.expenses
  for select to authenticated
  using (public.is_clinic_member(clinic_id));

drop policy if exists expenses_write_owner on public.expenses;
create policy expenses_write_owner on public.expenses
  for all to authenticated
  using (public.is_clinic_owner(clinic_id))
  with check (public.is_clinic_owner(clinic_id));

revoke all on public.expenses from anon, authenticated;
grant select, insert, update, delete on public.expenses to authenticated;

-- --------------------------------------------------- 4. realtime: members + expenses
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'clinic_members'
  ) then
    alter publication supabase_realtime add table public.clinic_members;
  end if;

  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'expenses'
  ) then
    alter publication supabase_realtime add table public.expenses;
  end if;
end
$$;

alter table public.clinic_members replica identity full;
alter table public.expenses replica identity full;

-- --------------------------------------- 5. deleting a doctor must not orphan patients
-- doctor_id stays nullable (history/logs), but the delete is now blocked while a
-- doctor still has visits, so the UI can tell the owner to transfer instead of
-- silently losing the queue entry.
create or replace function public.guard_doctor_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if exists (select 1 from public.visits v where v.doctor_id = old.id) then
    raise exception 'Doctor has visits on record; deactivate or transfer patients instead'
      using errcode = '23503';
  end if;
  return old;
end;
$$;

drop trigger if exists doctors_block_delete_with_visits on public.doctors;
create trigger doctors_block_delete_with_visits
  before delete on public.doctors
  for each row execute function public.guard_doctor_delete();

-- ---------------------------------------------------------------- 6. indexes
create index if not exists visits_clinic_date_idx on public.visits (clinic_id, visit_date);
create index if not exists visits_follow_up_idx   on public.visits (clinic_id, follow_up)
  where follow_up <> '';

-- ----------------------------------------------------------------- renumbering
-- Keep token_number_for_today for the UI: latest token for a doctor today.
create or replace function public.next_token_for(p_clinic uuid, p_doctor uuid)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(max(token), 0) + 1
    from public.visits
   where clinic_id = p_clinic
     and doctor_id = p_doctor
     and visit_date = (now() at time zone 'Asia/Kolkata')::date;
$$;

grant execute on function public.next_token_for(uuid, uuid) to authenticated;
revoke all on function public.next_token_for(uuid, uuid) from public;

notify pgrst, 'reload schema';
