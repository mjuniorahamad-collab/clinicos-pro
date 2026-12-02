-- plpgsql raised 42702 because RETURNS TABLE columns (user_id/email/role) collided
-- with table columns in the function body. Rename the outputs and qualify refs.
drop function if exists public.add_clinic_member_by_email(uuid, text, text);

create or replace function public.add_clinic_member_by_email(p_clinic uuid, p_email text, p_role text default 'staff')
returns table (member_user_id uuid, member_email text, member_role text)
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
  insert into public.clinic_members as cm (user_id, clinic_id, role) values (v_user, p_clinic, v_role)
  on conflict on constraint clinic_members_pkey do update set role = excluded.role;
  return query
    select cm.user_id, u.email::text, cm.role
    from public.clinic_members cm join auth.users u on u.id = cm.user_id
    where cm.clinic_id = p_clinic and cm.user_id = v_user;
end;
$$;
revoke all on function public.add_clinic_member_by_email(uuid, text, text) from public;
grant execute on function public.add_clinic_member_by_email(uuid, text, text) to authenticated;

drop function if exists public.list_clinic_members(uuid);

create or replace function public.list_clinic_members(p_clinic uuid)
returns table (member_user_id uuid, member_email text, member_role text, member_since timestamptz)
language sql stable security definer set search_path = public, auth, pg_temp as $$
  select cm.user_id, u.email::text, cm.role, cm.created_at
  from public.clinic_members cm join auth.users u on u.id = cm.user_id
  where cm.clinic_id = p_clinic and public.is_clinic_member(p_clinic)
  order by cm.created_at;
$$;
revoke all on function public.list_clinic_members(uuid) from public;
grant execute on function public.list_clinic_members(uuid) to authenticated;
