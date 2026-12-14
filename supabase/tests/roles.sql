-- Only for a fresh, disposable PostgreSQL instance (not a hosted Supabase project).
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
