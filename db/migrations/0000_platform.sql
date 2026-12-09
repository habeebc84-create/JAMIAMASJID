-- Platform layer for a plain PostgreSQL database (Neon, or any Postgres 15+).
--
-- The rest of the schema (0001–0003) was written against Supabase. This file
-- provides the small pieces it relied on, so the same Row Level Security,
-- triggers and security-definer functions keep protecting the data:
--   * database roles jamia_anon / jamia_authenticated / jamia_service_role. The app's server sets
--     `SET LOCAL ROLE jamia_authenticated` (or jamia_anon) for each request, together with
--     request.jwt.claims, so every RLS policy applies exactly as before.
--   * jamia_auth.users / jamia_auth.sessions, now also holding the app's own password hashes
--     (scrypt), TOTP secrets and hashed session tokens. No API role can read them.
--   * jamia_auth.uid() / jamia_auth.jwt() reading request.jwt.claims.
--   * jamia_storage.buckets / jamia_storage.objects, with file bytes stored in the database.
-- Server code that must bypass RLS (sign-in, rate limiting, account creation)
-- runs as the database owner, which owns every table.
--
-- Shared database: everything this site creates lives in its own schemas
-- (jamia, jamia_auth, jamia_storage, jamia_meta) and its own roles (jamia_*),
-- so it can sit in the same Neon database as another app without touching
-- that app's tables in "public". Nothing here creates, alters or grants
-- anything in the public schema.

create schema if not exists jamia;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'jamia_anon') then
    create role jamia_anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'jamia_authenticated') then
    create role jamia_authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'jamia_service_role') then
    create role jamia_service_role nologin noinherit;
  end if;
end $$;

-- the owner (the connection user) must be able to SET ROLE to the API roles
do $$
begin
  execute format('grant jamia_anon, jamia_authenticated, jamia_service_role to %I', current_user);
exception when others then
  raise notice 'role grant skipped: %', sqlerrm; -- already a member, or superuser
end $$;

create schema if not exists jamia_auth;

create table if not exists jamia_auth.users (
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

create table if not exists jamia_auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references jamia_auth.users(id) on delete cascade,
  token_hash text unique,
  aal text not null default 'aal1' check (aal in ('aal1', 'aal2')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '12 hours',
  user_agent text
);
create index if not exists sessions_user_idx on jamia_auth.sessions(user_id);

create or replace function jamia_auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create or replace function jamia_auth.uid() returns uuid language sql stable as $$
  select nullif(jamia_auth.jwt()->>'sub', '')::uuid
$$;

-- API roles may call jamia_auth.uid()/jamia_auth.jwt() but never read auth tables
grant usage on schema jamia_auth to jamia_anon, jamia_authenticated, jamia_service_role;
grant execute on function jamia_auth.jwt(), jamia_auth.uid() to jamia_anon, jamia_authenticated, jamia_service_role;
revoke all on jamia_auth.users, jamia_auth.sessions from jamia_anon, jamia_authenticated, jamia_service_role;

create schema if not exists jamia_storage;
create table if not exists jamia_storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table if not exists jamia_storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references jamia_storage.buckets(id),
  name text not null,
  owner uuid default jamia_auth.uid(),
  mime_type text,
  byte_size bigint,
  data bytea,
  created_at timestamptz not null default now(),
  unique (bucket_id, name)
);
alter table jamia_storage.objects enable row level security;
grant usage on schema jamia_storage to jamia_anon, jamia_authenticated, jamia_service_role;
grant select, insert, delete on jamia_storage.objects to jamia_anon, jamia_authenticated, jamia_service_role;
grant select on jamia_storage.buckets to jamia_anon, jamia_authenticated, jamia_service_role;

-- enforce each bucket's size and type limits for API roles
create or replace function jamia_storage.check_object() returns trigger
language plpgsql security definer set search_path = jamia_storage as $$
declare b jamia_storage.buckets;
begin
  select * into b from jamia_storage.buckets where id = new.bucket_id;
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
drop trigger if exists check_object on jamia_storage.objects;
create trigger check_object before insert on jamia_storage.objects
  for each row execute function jamia_storage.check_object();

-- public schema: API roles get table privileges, Row Level Security decides rows
grant usage on schema jamia to jamia_anon, jamia_authenticated, jamia_service_role;
alter default privileges in schema jamia grant all on tables to jamia_anon, jamia_authenticated, jamia_service_role;
alter default privileges in schema jamia grant all on sequences to jamia_anon, jamia_authenticated, jamia_service_role;
alter default privileges in schema jamia grant execute on functions to jamia_anon, jamia_authenticated, jamia_service_role;
