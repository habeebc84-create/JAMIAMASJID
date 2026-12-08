import "server-only";
import postgres from "postgres";

/**
 * Low-level SQL access. Production uses a plain PostgreSQL connection string
 * (DATABASE_URL — set automatically when Neon is added to the Vercel project).
 * Tests swap in an in-process PGlite database through setRunnerForTests().
 */
export type Row = Record<string, unknown>;
export type Tx = {
  query: (text: string, params?: (string | null)[]) => Promise<Row[]>;
  exec: (text: string) => Promise<void>;
};
export type Runner = { transaction: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T> };

export function databaseUrl(): string | null {
  const raw = (process.env.DATABASE_URL || process.env.POSTGRES_URL || "").trim();
  return raw || null;
}

let testRunner: Runner | null = null;
let pgRunner: Runner | null = null;

/** For tests only. */
export function setRunnerForTests(r: Runner | null) {
  testRunner = r;
}

export const isDbConfigured = () => Boolean(testRunner || databaseUrl());

function cleanUrl(url: string): string {
  // postgres.js forwards unknown URL parameters to the server as settings;
  // Neon adds channel_binding, which the server would reject as a setting.
  try {
    const u = new URL(url);
    u.searchParams.delete("channel_binding");
    return u.toString();
  } catch {
    return url;
  }
}

export function getRunner(): Runner | null {
  if (testRunner) return testRunner;
  const url = databaseUrl();
  if (!url) return null;
  if (!pgRunner) {
    const sql = postgres(cleanUrl(url), {
      prepare: false, // safe with Neon's pooled (PgBouncer) endpoint
      max: 3,
      idle_timeout: 20,
      connect_timeout: 10,
      onnotice: () => {},
    });
    pgRunner = {
      transaction: <T,>(fn: (tx: Tx) => Promise<T>) =>
        sql.begin(async (t) =>
          fn({
            // Every parameter is sent as TEXT (oid 25) and cast in SQL ($1::jsonb, $2::uuid…).
            // Without this postgres.js infers "$1::jsonb" as a json parameter and JSON-encodes
            // the already-serialised string a second time.
            query: async (text, params = []) =>
              (await t.unsafe(text, params.map((v) => (v === null ? null : t.typed(String(v), 25))) as never[])) as unknown as Row[],
            // multi-statement SQL (migrations) needs the simple query protocol
            exec: async (text) => {
              await t.unsafe(text).simple();
            },
          }),
        ) as Promise<T>,
    };
  }
  return pgRunner;
}
