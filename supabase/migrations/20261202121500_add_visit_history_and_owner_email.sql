-- Fields the UI needs: visit history (jsonb) and the owner's email for gating.
alter table public.visits  add column if not exists history jsonb not null default '[]'::jsonb;
alter table public.clinics add column if not exists owner_email text;
create index if not exists visits_updated_idx on public.visits (clinic_id, updated_at desc);

update public.clinics c
set owner_email = u.email
from public.clinic_members m join auth.users u on u.id = m.user_id
where m.clinic_id = c.id and m.role = 'owner' and c.owner_email is null;
