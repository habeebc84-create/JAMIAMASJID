-- Platform layer for a plain PostgreSQL database (Neon, or any Postgres 15+).
--
-- The rest of the schema (0001–0003) was written against Supabase. This file
-- provides the small pieces it relied on, so the same Row Level Security,
-- triggers and security-definer functions keep protecting the data:
--   * database roles anon / authenticated / service_role. The app's server sets
--     `SET LOCAL ROLE authenticated` (or anon) for each request, together with
--     request.jwt.claims, so every RLS policy applies exactly as before.
--   * auth.users / auth.sessions, now also holding the app's own password hashes
--     (scrypt), TOTP secrets and hashed session tokens. No API role can read them.
--   * auth.uid() / auth.jwt() reading request.jwt.claims.
--   * storage.buckets / storage.objects, with file bytes stored in the database.
-- Server code that must bypass RLS (sign-in, rate limiting, account creation)
-- runs as the database owner, which owns every table.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit;
  end if;
end $$;

-- the owner (the connection user) must be able to SET ROLE to the API roles
do $$
begin
  execute format('grant anon, authenticated, service_role to %I', current_user);
exception when others then
  raise notice 'role grant skipped: %', sqlerrm; -- already a member, or superuser
end $$;

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_app_meta_data jsonb not null default '{}'::jsonb,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  encrypted_password text,
  banned_until timestamptz,
  totp_secret text,
  totp_confirmed_at timestamptz,
  totp_last_step bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text unique,
  aal text not null default 'aal1' check (aal in ('aal1', 'aal2')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '12 hours',
  user_agent text
);
create index if not exists sessions_user_idx on auth.sessions(user_id);

create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt()->>'sub', '')::uuid
$$;

-- API roles may call auth.uid()/auth.jwt() but never read auth tables
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;
revoke all on auth.users, auth.sessions from anon, authenticated, service_role;

create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text not null,
  owner uuid default auth.uid(),
  mime_type text,
  byte_size bigint,
  data bytea,
  created_at timestamptz not null default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant select, insert, delete on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;

-- enforce each bucket's size and type limits for API roles
create or replace function storage.check_object() returns trigger
language plpgsql security definer set search_path = storage as $$
declare b storage.buckets;
begin
  select * into b from storage.buckets where id = new.bucket_id;
  if b.id is null then raise exception 'unknown bucket' using errcode = '22023'; end if;
  new.byte_size := coalesce(octet_length(new.data), 0);
  if b.file_size_limit is not null and new.byte_size > b.file_size_limit then
    raise exception 'file too large' using errcode = '22023';
  end if;
  if b.allowed_mime_types is not null and not (new.mime_type = any (b.allowed_mime_types)) then
    raise exception 'file type not allowed' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists check_object on storage.objects;
create trigger check_object before insert on storage.objects
  for each row execute function storage.check_object();

-- public schema: API roles get table privileges, Row Level Security decides rows
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
