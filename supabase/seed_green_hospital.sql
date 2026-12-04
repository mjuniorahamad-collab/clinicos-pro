-- ===========================================================================
-- clinicOS Pro — restore the "Green Hospital" clinic on the DEDICATED project
--
-- Source: the old shared project ystbwwvoqojfmmbqopmm (read-only, nothing was
-- written back to it). Only clinicOS rows are reproduced here.
--
-- WHEN TO RUN: after the owner has signed up on the new project, so that
-- auth.users has exactly one row. The membership is then attached to that user.
-- Safe to re-run: it inserts nothing that already exists.
-- ===========================================================================

do $$
declare
  v_user uuid;
  v_clinic constant uuid := '6814d4f0-1ef6-4042-b825-cefce48e1af7';
  v_email text := 'm.juniorahamad@gmail.com';
begin
  select id into v_user from auth.users where lower(email) = lower(v_email);

  if v_user is null then
    raise exception 'No account for % yet — sign up in the app first', v_email;
  end if;

  insert into public.clinics (id, name, address, phone, review_url, owner_email, created_at)
  values (v_clinic, 'Green Hospital', 'Near Police Station, Kandhla, Shamli (UP)',
          '8630822181', '', v_email, '2026-12-02 14:14:45.623606+00')
  on conflict (id) do nothing;

  insert into public.clinic_members (clinic_id, user_id, role)
  values (v_clinic, v_user, 'owner')
  on conflict (clinic_id, user_id) do update set role = 'owner';

  raise notice 'Green Hospital ready for %', v_email;
end $$;

-- Verification
select c.name, c.id, c.owner_email, cm.role,
       (select count(*) from public.doctors d where d.clinic_id = c.id) as doctors,
       (select count(*) from public.visits v where v.clinic_id = c.id) as visits,
       (select count(*) from public.expenses e where e.clinic_id = c.id) as expenses
  from public.clinics c
  join public.clinic_members cm on cm.clinic_id = c.id;
