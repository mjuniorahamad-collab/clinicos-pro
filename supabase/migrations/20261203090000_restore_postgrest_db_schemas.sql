-- Fix PostgREST PGRST002 ("Could not query the database for the schema cache")
--
-- Symptom: every REST/RPC call from the app fails with HTTP 503 + PGRST002 while
-- the database itself is perfectly healthy (auth works, SQL editor works).
-- The `rest` service reports UNHEALTHY with an empty `db_schema`.
--
-- Root cause: PostgREST gets its list of exposed schemas from the
-- `pgrst.db_schemas` setting on the `authenticator` role. When that setting is
-- missing (or names a schema that no longer exists) PostgREST cannot build the
-- schema cache, so the whole Data API returns PGRST002. `NOTIFY pgrst,
-- 'reload schema'` cannot help: the config itself is wrong, not merely stale.
--
-- Fix: set the setting to the schemas this project actually has. Only `public`
-- holds application tables, so `public` alone is sufficient and is what the app
-- needs; the others are Supabase's standard extras and are kept because the
-- dashboard writes them by default.

alter role authenticator set pgrst.db_schemas = 'public, storage, graphql_public';

-- The Data API also needs USAGE on every schema it exposes. `public` was the
-- only one granted on this project; grant the rest so introspection succeeds.
grant usage on schema storage to authenticator;
grant usage on schema graphql_public to authenticator;

-- Ask PostgREST to re-read its config (not just the schema) so it picks up the
-- setting above without needing a project restart.
notify pgrst, 'reload config';
