/**
 * The site may share one Neon database with another app (Habeeb Restaurant uses
 * "public": orders, sales, sessions, settings, stock, submissions). These tests
 * prove the migrations keep to the jamia* schemas, leave "public" untouched,
 * are idempotent, and work for a non-superuser owner with CREATEROLE — the
 * privileges Neon gives its default database owner.
 */
import { PGlite } from "@electric-sql/pglite";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { applyMigrations, loadSqlFiles } from "@/lib/db/migrate";
import { databaseUrl, DATABASE_URL_VARS } from "@/lib/db/runner";
import { pgliteRunner } from "./harness";

const root = path.resolve(__dirname, "../..");

async function restaurantDb() {
  const pg = new PGlite();
  // a non-superuser owner, like Neon's neondb_owner (CREATEROLE + CREATEDB, no SUPERUSER)
  await pg.exec(`
    create role app_owner login createrole createdb;
    grant create on database postgres to app_owner;
    grant all on schema public to app_owner;
    set role app_owner;
    create table public.orders (id serial primary key, item text, qty int);
    create table public.sessions (id text primary key, data text);
    create table public.settings (key text primary key, value text);
    create table public.stock (item text primary key, qty int);
    create table public.menu_items (id serial primary key, name text);
    insert into public.orders(item, qty) values ('biryani', 2), ('grill', 1);
    insert into public.sessions values ('s1', 'table-3');
    insert into public.settings values ('gst', 'off');
    insert into public.stock values ('biryani', 40), ('butter', 40), ('grill', 40);
    insert into public.menu_items(name) values ('Biryani');
    reset role;
  `);
  return pg;
}

/** Runs the real migrations as the non-superuser owner. */
async function migrateAsOwner(pg: PGlite) {
  const runner = pgliteRunner(pg);
  return runner.transaction(async (tx) => {
    await tx.exec("set local role app_owner");
    return applyMigrations(tx, loadSqlFiles(root));
  });
}

async function publicSnapshot(pg: PGlite) {
  const tables = (await pg.query(`select table_name, column_name, data_type from information_schema.columns
    where table_schema = 'public' order by table_name, column_name`)).rows;
  const rows = {
    orders: (await pg.query(`select * from public.orders order by id`)).rows,
    sessions: (await pg.query(`select * from public.sessions`)).rows,
    settings: (await pg.query(`select * from public.settings`)).rows,
    stock: (await pg.query(`select * from public.stock order by item`)).rows,
    menu_items: (await pg.query(`select * from public.menu_items`)).rows,
  };
  const functions = (await pg.query(`select proname from pg_proc where pronamespace = 'public'::regnamespace order by 1`)).rows;
  const defaultAcl = (await pg.query(`select defaclrole::regrole::text as r, defaclobjtype as t from pg_default_acl d
    join pg_namespace n on n.oid = d.defaclnamespace where n.nspname = 'public'`)).rows;
  const triggers = (await pg.query(`select tgname from pg_trigger t join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not t.tgisinternal`)).rows;
  const policies = (await pg.query(`select policyname from pg_policies where schemaname = 'public'`)).rows;
  const rls = (await pg.query(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relrowsecurity`)).rows;
  return { tables, rows, functions, defaultAcl, triggers, policies, rls };
}

describe("shared database (Neon habeeb-db)", () => {
  test("migrations leave the other app's public schema exactly as it was", async () => {
    const pg = await restaurantDb();
    const before = await publicSnapshot(pg);
    const applied = await migrateAsOwner(pg);
    expect(applied).toContain("0000_platform.sql");
    expect(applied).toContain("seed.sql");
    expect(await publicSnapshot(pg)).toEqual(before);

    // no Jamia role can see the restaurant's tables
    for (const role of ["jamia_anon", "jamia_authenticated", "jamia_service_role"]) {
      for (const t of ["orders", "sessions", "settings", "stock", "menu_items"]) {
        const r = await pg.query<{ ok: boolean }>(`select has_table_privilege($1, $2, 'select') as ok`, [role, `public.${t}`]);
        expect(r.rows[0].ok, `${role} on public.${t}`).toBe(false);
      }
    }
  }, 60_000);

  test("every Jamia object lives in the jamia* schemas", async () => {
    const pg = await restaurantDb();
    await migrateAsOwner(pg);
    const schemas = (await pg.query<{ s: string }>(`select distinct n.nspname as s from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where c.relkind in ('r', 'v', 'm', 'p', 'S') and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast')
      order by 1`)).rows.map((r) => r.s);
    expect(schemas).toEqual(["jamia", "jamia_auth", "jamia_meta", "jamia_storage", "public"]);
    const publicTables = (await pg.query<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public' order by 1`)).rows.map((r) => r.t);
    expect(publicTables).toEqual(["menu_items", "orders", "sessions", "settings", "stock"]);
    const jamiaTables = (await pg.query<{ n: number }>(`select count(*)::int as n from pg_tables where schemaname = 'jamia'`)).rows[0].n;
    expect(jamiaTables).toBeGreaterThanOrEqual(25);
    // the site's own sessions table is separate from the restaurant's public.sessions
    expect((await pg.query(`select 1 from pg_tables where schemaname = 'jamia_auth' and tablename = 'sessions'`)).rows).toHaveLength(1);
  }, 60_000);

  test("re-running the migrations is a no-op", async () => {
    const pg = await restaurantDb();
    await migrateAsOwner(pg);
    const before = await publicSnapshot(pg);
    expect(await migrateAsOwner(pg)).toEqual([]);
    expect(await publicSnapshot(pg)).toEqual(before);
  }, 60_000);
});

describe("database URL variables", () => {
  test("accepts the plain and the HABEEB_DB_-prefixed Neon names, pooled first", () => {
    expect(DATABASE_URL_VARS).toEqual(["DATABASE_URL", "POSTGRES_URL", "HABEEB_DB_DATABASE_URL", "HABEEB_DB_POSTGRES_URL"]);
    expect(databaseUrl({})).toBeNull();
    expect(databaseUrl({ HABEEB_DB_DATABASE_URL: "postgres://a", HABEEB_DB_DATABASE_URL_UNPOOLED: "postgres://u" })).toBe("postgres://a");
    expect(databaseUrl({ HABEEB_DB_POSTGRES_URL: "postgres://p" })).toBe("postgres://p");
    expect(databaseUrl({ DATABASE_URL: "postgres://d", HABEEB_DB_DATABASE_URL: "postgres://a" })).toBe("postgres://d");
    expect(databaseUrl({ DATABASE_URL: "  ", POSTGRES_URL: "postgres://x" })).toBe("postgres://x");
  });
});

test("a seed failure rolls back the entire first install, including the migration log", async () => {
  const pg = await restaurantDb();
  try {
    const files = loadSqlFiles(root);
    const seed = files.at(-1)!;
    expect(seed.name).toBe("seed.sql");
    seed.sql += "\nselect 1 / 0;";
    await expect(pgliteRunner(pg).transaction((tx) => applyMigrations(tx, files))).rejects.toThrow(/division by zero/);
    const { rows } = await pg.query("select nspname from pg_namespace where nspname like 'jamia%'");
    expect(rows).toEqual([]);
    await migrateAsOwner(pg);
  } finally {
    await pg.close();
  }
});
