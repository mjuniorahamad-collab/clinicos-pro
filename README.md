# ClinicOS Pro

Multi-doctor clinic OS: token queue, vitals, prescriptions, billing and follow-ups
— with **login** and **live multi-device sync** on top of Supabase.

- **Frontend:** Next.js 16 (App Router), React 19, Tailwind 4 + custom glass theme
- **Backend:** Supabase (Postgres + Auth + Realtime), RLS enforced
- **Hosting:** Vercel — production: https://clinicos-pro-ivory.vercel.app

> **Deployment rule:** clinicOS Pro owns a **dedicated Supabase project**.
> Never point it at a shared project or one that holds another app's tables.
> Read this file first when provisioning a new environment.

## Auth

Email + password through Supabase Auth. The session is persisted per device
(`clinicos-auth` storage key) and refreshed automatically, so a phone, a tablet at
reception and the doctor's laptop each stay signed in.

- First sign-in → onboarding creates the clinic and makes you **owner**
  (`create_clinic_for_current_user`), seeding three starter doctors.
- Owner adds staff from **Clinic Settings → Staff Access** by email
  (`add_clinic_member_by_email`). They must create an account first.
- `anon` has **no grants** on `clinics`, `doctors`, `visits` or `clinic_members`;
  every read/write requires a signed-in session and is scoped to the clinics the
  user belongs to.

## Live multi-device sync

Every mutation goes straight to Postgres; Supabase Realtime streams the changed
rows to every signed-in device of that clinic. The hook
(`src/lib/useClinicData.ts`) coalesces bursts of events into one refetch, and
falls back to a 15s poll plus a refetch when the tab regains focus or the browser
comes back online — so a dropped socket never leaves a stale queue.

Token numbers are allocated in the `register_visit()` SQL function against a
unique index on `(clinic_id, doctor_id, visit_date, token)`. Two receptionists
pressing "token" at the same instant can never create #12 twice.

## Layout

```
src/app/page.tsx            main ClinicOS UI (dashboard, queue, billing, doctors, settings)
src/app/layout.tsx          root layout
src/components/AuthGate.tsx login / signup screen
src/components/Onboarding.tsx clinic setup for the first owner
src/lib/clinic-store.ts     Supabase data layer (auth, CRUD, realtime)
src/lib/useClinicData.ts    auth gating + live data hook
supabase/migrations/        applied migrations (see below)
supabase/000_clinicos_full_schema.sql  full schema in one file — new project bootstrap
supabase/seed_green_hospital.sql       clinic row imported from the old project
public/styles.css           glass theme
```

## Database migrations

All migrations are applied to the **dedicated** clinicOS project
(`dntddhvtoqlqkclyfngi`, ap-south-1). `supabase/000_clinicos_full_schema.sql`
is the same end state in a single re-runnable file — use it to bootstrap any
brand-new project.

1. `20261202120000_auth_membership_rls_realtime.sql` — `clinic_members`, RLS
   policies, grant lockdown, `create_clinic_for_current_user()`,
   `register_visit()`, realtime publication, `updated_at` triggers
2. `20261202120500_add_member_by_email.sql` — owner-granted team access
3. `20261202121000_fix_add_member_ambiguous_columns.sql` — renamed RPC output
   columns to avoid plpgsql name clashes
4. `20261202121500_add_visit_history_and_owner_email.sql` — `visits.history`,
   `clinics.owner_email` used for owner detection in the UI

## Local development

```bash
cp .env.example .env.local     # values match the Vercel project env vars
npm install
npm run dev                    # http://localhost:3000
```

Required environment variables (`.env.example`):

- `NEXT_PUBLIC_SUPABASE_URL` — the clinicOS project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — the `sb_publishable_…` key of that project

Both are public by design (they ship in the browser bundle); RLS is what protects
the data. Never commit a `service_role` / `sb_secret_…` key.

## Deploy

Push to `main`; Vercel builds with `npm run build`.
