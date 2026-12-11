-- Minimal stand-in for the parts of Supabase the migrations rely on, so RLS can be
-- tested on a plain local PostgreSQL. NOT applied to a real Supabase project.
create role authenticated nologin;
create role anon nologin;
create schema auth;
create schema extensions;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to authenticated, anon;
