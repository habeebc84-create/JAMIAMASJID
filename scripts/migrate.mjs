#!/usr/bin/env node
// Applies db/migrations/*.sql and db/seed.sql to DATABASE_URL (or POSTGRES_URL,
// HABEEB_DB_DATABASE_URL, HABEEB_DB_POSTGRES_URL — same order as src/lib/db/runner.ts).
// Everything goes into the jamia* schemas; nothing is created in "public".
// Same rules as src/lib/db/migrate.ts, which also runs automatically on the first
// database request: each migration once, in name order; the seed again whenever
// it changes; one transaction under an advisory lock. Safe to run repeatedly.
//   DATABASE_URL=postgres://… npm run db:migrate
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";

const VARS = ["DATABASE_URL", "POSTGRES_URL", "HABEEB_DB_DATABASE_URL", "HABEEB_DB_POSTGRES_URL"];
const raw = (VARS.map((v) => process.env[v] ?? "").find((v) => v.trim()) ?? "").trim();
if (!raw) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
const url = new URL(raw);
url.searchParams.delete("channel_binding");

const root = path.resolve(import.meta.dirname, "..");
const dir = path.join(root, "db", "migrations");
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()
  .map((name) => ({ name, sql: readFileSync(path.join(dir, name), "utf8") }));
files.push({ name: "seed.sql", sql: readFileSync(path.join(root, "db", "seed.sql"), "utf8") });
const sha = (s) => createHash("sha256").update(s).digest("hex");

const sql = postgres(url.toString(), { prepare: false, max: 1, onnotice: () => {} });
try {
  const applied = await sql.begin(async (t) => {
    await t.unsafe("set local search_path to jamia, jamia_auth, jamia_storage");
    await t.unsafe("select pg_advisory_xact_lock(7314002026)");
    await t.unsafe(`create schema if not exists jamia_meta;
      create table if not exists jamia_meta.schema_migrations (
        name text primary key, checksum text not null, applied_at timestamptz not null default now());
      revoke all on schema jamia_meta from public;`).simple();
    const done = new Map((await t.unsafe("select name, checksum from jamia_meta.schema_migrations")).map((r) => [r.name, r.checksum]));
    const out = [];
    for (const f of files) {
      const sum = sha(f.sql);
      const prev = done.get(f.name);
      if (prev && !(f.name === "seed.sql" && prev !== sum)) continue;
      await t.unsafe(f.sql).simple();
      await t.unsafe(`insert into jamia_meta.schema_migrations(name, checksum) values ($1, $2)
        on conflict (name) do update set checksum = excluded.checksum, applied_at = now()`, [f.name, sum]);
      out.push(f.name);
    }
    return out;
  });
  console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Database is already up to date.");
} catch (err) {
  console.error("Migration failed:", err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
