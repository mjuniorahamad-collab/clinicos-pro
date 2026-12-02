-- ClinicOS Pro — Production PostgreSQL Schema for Supabase
-- Run this in your Supabase SQL Editor

-- 1. Clinics (White-label settings)
create table if not exists clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Aapka Clinic',
  address text default 'Main Market, City',
  phone text default '+91 98765 43210',
  owner_email text,
  created_at timestamptz default now()
);

-- 2. Doctors
create table if not exists doctors (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid references clinics(id) on delete cascade,
  name text not null,
  specialty text not null default 'General OPD',
  reg_no text default '',
  fee integer not null default 300,
  color text default 'bg-blue-600',
  active boolean default true,
  created_at timestamptz default now()
);

-- 3. Patients & Visits (Queue)
create table if not exists visits (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid references clinics(id) on delete cascade,
  token integer not null,
  patient_name text not null,
  phone text not null,
  age text default '-',
  doctor_id uuid references doctors(id) on delete set null,
  status text not null default 'waiting', -- waiting | in_consultation | hold | completed
  fee integer not null default 300,
  payment_mode text default 'Pending', -- Cash | UPI | Pending
  paid boolean default false,
  bp text default '',
  temp text default '',
  weight text default '',
  spo2 text default '',
  notes text default '',
  follow_up text default '',
  visit_date date default current_date,
  created_at timestamptz default now()
);

-- Enable Realtime for live queue sync across devices
alter publication supabase_realtime add table visits;
alter publication supabase_realtime add table doctors;

-- Basic RLS (Enable and allow authenticated users)
alter table clinics enable row level security;
alter table doctors enable row level security;
alter table visits enable row level security;

create policy "Allow authenticated access to clinics" on clinics for all to authenticated using (true) with check (true);
create policy "Allow authenticated access to doctors" on doctors for all to authenticated using (true) with check (true);
create policy "Allow authenticated access to visits" on visits for all to authenticated using (true) with check (true);
