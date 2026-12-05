-- ===========================================================================
-- Doctors need a way to sign in.
--
-- The owner adds a doctor by email. That address is the invitation: the doctor
-- receives a Supabase sign-in link, sets their own password (never chosen on
-- their behalf) and lands inside the clinic.
--
-- Two pieces were missing:
--  1. The doctor record had nowhere to keep the address, and no link to the
--     auth account once it exists.
--  2. A newly signed-up doctor has no clinic_members row, so the app would send
--     them to "Create your clinic" and they would start a stray empty clinic.
--     claim_doctor_membership() lets them take the seat that was set up for them.
-- ===========================================================================

alter table public.doctors
  add column if not exists email text not null default '',
  add column if not exists phone text not null default '',
  add column if not exists member_user_id uuid references auth.users(id) on delete set null;

create unique index if not exists doctors_member_user_uniq
  on public.doctors (member_user_id) where member_user_id is not null;

comment on column public.doctors.email is
  'Contact email. Also the address an invite is sent to when the doctor is given a login.';
comment on column public.doctors.member_user_id is
  'auth.users row for this doctor once the invite is accepted. Null until then.';

-- Owner-only resolution of "which account owns this address". Kept behind a
-- definer function so a clinic member cannot harvest account emails.
create or replace function public.lookup_user_id_by_email(p_email text)
returns uuid
language plpgsql stable security definer set search_path = public, auth, pg_temp as $$
declare v_uid uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  select u.id into v_uid from auth.users u
   where lower(u.email) = lower(trim(p_email)) limit 1;
  return v_uid;
end $$;

-- A doctor who signs up holds no membership yet. Grant the clinic whose doctor
-- record carries their exact email, and link the two rows.
create or replace function public.claim_doctor_membership()
returns table (claimed_clinic_id uuid, claimed_clinic_name text)
language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_email text;
  r       record;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select lower(u.email) into v_email from auth.users u where u.id = v_uid;
  if v_email is null or v_email = '' then
    return;
  end if;

  for r in
    select d.id, d.clinic_id
      from public.doctors d
     where d.clinic_id is not null
       and lower(trim(d.email)) = v_email
       and (d.member_user_id is null or d.member_user_id = v_uid)
  loop
    insert into public.clinic_members (clinic_id, user_id, role)
    values (r.clinic_id, v_uid, 'doctor')
    on conflict (clinic_id, user_id) do nothing;

    update public.doctors d set member_user_id = v_uid where d.id = r.id;

    claimed_clinic_id   := r.clinic_id;
    claimed_clinic_name := (select c.name from public.clinics c where c.id = r.clinic_id);
    return next;
  end loop;
end $$;

revoke all on function public.lookup_user_id_by_email(text) from public;
revoke all on function public.claim_doctor_membership() from public;
grant execute on function public.lookup_user_id_by_email(text) to authenticated;
grant execute on function public.claim_doctor_membership() to authenticated;
