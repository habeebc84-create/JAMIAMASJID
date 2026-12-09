import "server-only";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { getRunner, type Tx } from "./runner";

/**
 * Applies db/migrations/*.sql (once each, in name order) and then db/seed.sql
 * (again whenever its content changes; it is idempotent). Runs automatically on
 * the first database request of each server instance, inside one transaction
 * holding an advisory lock, so parallel cold starts cannot apply anything twice.
 * The same code runs from `npm run db:migrate`.
 */
const LOCK = 7_314_002_026;

export type SqlFile = { name: string; sql: string };

export function loadSqlFiles(root = process.cwd()): SqlFile[] {
  const dir = path.join(root, "db", "migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()
    .map((name) => ({ name, sql: readFileSync(path.join(dir, name), "utf8") }));
  files.push({ name: "seed.sql", sql: readFileSync(path.join(root, "db", "seed.sql"), "utf8") });
  return files;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function applyMigrations(tx: Tx, files: SqlFile[]): Promise<string[]> {
  await tx.query(`select pg_advisory_xact_lock(${LOCK})`);
  await tx.exec(`create schema if not exists jamia_meta;
    create table if not exists jamia_meta.schema_migrations (
      name text primary key, checksum text not null, applied_at timestamptz not null default now());
    revoke all on schema jamia_meta from public;`);
  const done = new Map((await tx.query(`select name, checksum from jamia_meta.schema_migrations`)).map((r) => [String(r.name), String(r.checksum)]));
  const applied: string[] = [];
  for (const f of files) {
    const sum = sha(f.sql);
    const prev = done.get(f.name);
    const rerun = f.name === "seed.sql" && prev !== sum;
    if (prev && !rerun) continue;
    await tx.exec(f.sql);
    await tx.query(
      `insert into jamia_meta.schema_migrations(name, checksum) values ($1, $2)
       on conflict (name) do update set checksum = excluded.checksum, applied_at = now()`,
      [f.name, sum],
    );
    applied.push(f.name);
  }
  return applied;
}

let ready: Promise<void> | null = null;

/** Resolves once the schema is current. A failure is retried on the next request. */
export function ensureMigrated(): Promise<void> {
  if (!ready) {
    const runner = getRunner();
    if (!runner) return Promise.reject(new Error("DATABASE_URL is not set"));
    ready = runner.transaction((tx) => applyMigrations(tx, loadSqlFiles())).then(
      (applied) => {
        if (applied.length) console.info("[db] applied:", applied.join(", "));
      },
      (err) => {
        ready = null;
        throw err;
      },
    );
  }
  return ready;
}

export function _resetMigrationState() {
  ready = null;
}
