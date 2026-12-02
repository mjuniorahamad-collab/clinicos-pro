-- Owner-granted staff access by email (the person must have signed up first).
create or replace function public.add_clinic_member_by_email(p_clinic uuid, p_email text, p_role text default 'staff')
returns table (user_id uuid, email text, role text)
language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare v_user uuid; v_role text;
begin
  if not public.is_clinic_owner(p_clinic) then
    raise exception 'Only the clinic owner can add staff' using errcode = '42501';
  end if;
  v_role := coalesce(nullif(trim(p_role), ''), 'staff');
  if v_role not in ('owner','doctor','reception','staff') then
    raise exception 'Invalid role' using errcode = '22023';
  end if;
  select u.id into v_user from auth.users u where lower(u.email) = lower(trim(p_email)) limit 1;
  if v_user is null then
    raise exception 'No account found for that email. Ask them to sign up first.' using errcode = '22023';
  end if;
  insert into public.clinic_members (user_id, clinic_id, role) values (v_user, p_clinic, v_role)
  on conflict (user_id, clinic_id) do update set role = excluded.role;
  return query select m.user_id, u.email::text, m.role from public.clinic_members m join auth.users u on u.id = m.user_id
    where m.clinic_id = p_clinic and m.user_id = v_user;
end;
$$;
revoke all on function public.add_clinic_member_by_email(uuid, text, text) from public;
grant execute on function public.add_clinic_member_by_email(uuid, text, text) to authenticated;

create or replace function public.list_clinic_members(p_clinic uuid)
returns table (user_id uuid, email text, role text, created_at timestamptz)
language sql stable security definer set search_path = public, auth, pg_temp as $$
  select m.user_id, u.email::text, m.role, m.created_at
  from public.clinic_members m join auth.users u on u.id = m.user_id
  where m.clinic_id = p_clinic and public.is_clinic_member(p_clinic)
  order by m.created_at;
$$;
revoke all on function public.list_clinic_members(uuid) from public;
grant execute on function public.list_clinic_members(uuid) to authenticated;
