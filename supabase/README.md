# Supabase — clinicOS Pro ka apna dedicated project

clinicOS Pro **kabhi bhi** kisi shared Supabase project par nahi chalega. Isi galti
ki wajah se app ek school project ke database me ghus gaya tha; ye file usse
dobara hone se rokne ke liye hai.

## Project

| | |
|---|---|
| Name | `clinicos-pro` |
| Project ref | `dntddhvtoqlqkclyfngi` |
| Region | `ap-south-1` (Mumbai) |
| Postgres | 17 |
| URL | `https://dntddhvtoqlqkclyfngi.supabase.co` |
| Browser key | `sb_publishable_gYw54rI0QaJ4zhnkUnGNQw_5gSqY1Jt` (public by design) |

`sb_secret_…` / `service_role` key **kabhi** repo me ya browser me nahi jaati.

## Naya project zero se banane ka runbook

1. Supabase dashboard → **New project** (khud banayein — kisi agent se account me
   resource create na karwayein), region `ap-south-1`, plan free.
2. SQL Editor me `supabase/000_clinicos_full_schema.sql` chalayein. Ye re-runnable
   hai: tables, RLS, policies, helpers, RPCs, triggers, indexes, realtime
   publication, IST visit dates, aur PostgREST schema list — sab.
3. **Settings → API** se URL + publishable key copy karein, Vercel project ke
   `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` me daalein
   (production + preview + development), phir redeploy.
4. **Authentication → URL Configuration**:
   - Site URL: `https://clinicos-pro-ivory.vercel.app`
   - Redirect URLs: `https://clinicos-pro-ivory.vercel.app/**`,
     `http://localhost:3000/**`
5. **Authentication → SMTP** (Brevo): host `smtp-relay.brevo.com`, port `587`,
   login `c664ca001@smtp-brevo.com`, sender `ClinicOS Pro <m.juniorahamad@gmail.com>`.
   SMTP pass dashboard me daalein — chat me kabhi nahi.
6. App par pehla sign-up karein (wo owner ban jata hai), uske baad
   `supabase/seed_green_hospital.sql` chalayein.

## Migration files

`supabase/migrations/` me wahi end state timestamped form me hai, aur
`000_clinicos_full_schema.sql` usi ka single-file version hai. Dono me se ek hi
chalayein — dono ek doosre ke upar chalne par bhi safe hain (`if not exists`,
`create or replace`, `drop policy if exists`).

## Kya check karein (health gate)

```sql
select count(*) filter (where rowsecurity) as rls_on, count(*) as tables
  from pg_tables where schemaname = 'public';                    -- 5 / 5

select count(*) from pg_policies where schemaname = 'public';     -- 9

select tablename from pg_publication_tables
 where pubname = 'supabase_realtime';                             -- 5 rows

select rolconfig from pg_roles where rolname = 'authenticator';   -- pgrst.db_schemas
```

Agar REST `PGRST002` de raha hai to `alter role authenticator set
pgrst.db_schemas` missing hai — schema file ka step 8 use karta hai.
