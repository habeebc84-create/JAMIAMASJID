/**
 * Runs the real migrations in PGlite (Postgres compiled to WASM) with minimal
 * stand-ins for the parts of Supabase the migrations depend on:
 *   - roles anon / authenticated / service_role (service_role has BYPASSRLS)
 *   - auth.users, auth.sessions, auth.uid(), auth.jwt() reading request.jwt.claims
 *     exactly the way Supabase's PostgREST sets them
 *   - storage.buckets / storage.objects
 *   - Supabase's default grants on the public schema
 * This proves the SQL and the RLS logic. It does NOT prove Supabase Auth itself,
 * the PostgREST layer or Storage — those need a real project.
 */
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const root = path.resolve(__dirname, "../..");
const sql = (f: string) => readFileSync(path.join(root, f), "utf8");

const SUPABASE_STUBS = `
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_app_meta_data jsonb not null default '{}'::jsonb,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt()->>'sub', '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;

create schema storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text not null,
  owner uuid
);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.objects to anon, authenticated, service_role;

-- Supabase's default privileges on public (RLS is what actually protects rows)
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

export type Who =
  | { role: "anon" }
  | { role: "service_role" }
  | { role: "authenticated"; sub: string; aal?: "aal1" | "aal2"; iat?: number };

export class Db {
  constructor(public pg: PGlite) {}

  /** Run statements as a given API role, in a transaction that is always rolled back unless keep=true. */
  async as<T = Record<string, unknown>>(who: Who, query: string, params: unknown[] = [], keep = true) {
    const claims =
      who.role === "authenticated"
        ? { sub: who.sub, role: "authenticated", aal: who.aal ?? "aal1", iat: who.iat ?? Math.floor(Date.now() / 1000) }
        : { role: who.role };
    return this.pg.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
      await tx.exec(`set local role ${who.role}`);
      const res = await tx.query<T>(query, params);
      if (!keep) await tx.rollback();
      return res.rows;
    });
  }

  /** Superuser (migrations / SQL editor). */
  async root<T = Record<string, unknown>>(query: string, params: unknown[] = []) {
    return (await this.pg.query<T>(query, params)).rows;
  }

  /** Create an admin exactly as the provisioning script / Super Admin action would. */
  async provision(username: string, designation: "super_admin" | "imam" | "treasurer" | "editor", opts: { mustChange?: boolean } = {}) {
    const id = randomUUID();
    await this.root(
      `insert into auth.users(id, email, raw_app_meta_data) values ($1, $2, $3)`,
      [id, `${username}@admin.invalid`, JSON.stringify({ jm_provisioned: "true", username, full_name: `${username} test` })],
    );
    await this.root(`insert into public.user_roles(user_id, role_key) values ($1, $2)`, [id, designation]);
    if (designation !== "super_admin") {
      await this.root(
        `insert into public.user_permissions(user_id, module, action)
         select $1, t.module, t.action from public.role_permission_templates t
         join public.permissions c using (module, action)
         where t.role_key = $2 and not c.super_admin_only`,
        [id, designation],
      );
    }
    if (!opts.mustChange) await this.root(`update public.profiles set must_change_password = false where id = $1`, [id]);
    return id;
  }
}

export async function createDb(): Promise<Db> {
  const pg = new PGlite();
  await pg.exec(SUPABASE_STUBS);
  for (const file of readdirSync(path.join(root, "supabase/migrations")).filter((name) => name.endsWith(".sql")).sort()) {
    await pg.exec(sql(`supabase/migrations/${file}`));
  }
  await pg.exec(sql("supabase/seed.sql"));
  return new Db(pg);
}
