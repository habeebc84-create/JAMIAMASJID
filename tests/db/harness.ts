/**
 * Runs the real migrations (db/migrations/0000–0003 + db/seed.sql) in PGlite —
 * PostgreSQL compiled to WASM — through the SAME migration runner the app uses
 * in production. 0000_platform.sql provides the roles, jamia_auth.uid()/jamia_auth.jwt()
 * and storage tables, so this proves the SQL, the RLS logic and the app's own
 * query builder / sign-in code together. It does not prove the network path to
 * Neon or Vercel's runtime.
 */
import { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { applyMigrations, loadSqlFiles } from "@/lib/db/migrate";
import type { Runner } from "@/lib/db/runner";

const root = path.resolve(__dirname, "../..");

/** Adapts PGlite to the app's Runner interface (text parameters, like production). */
export function pgliteRunner(pg: PGlite): Runner {
  return {
    transaction: (fn) => pg.transaction(async (tx) => { await tx.exec("set local search_path to jamia, jamia_auth, jamia_storage"); return fn({
      query: async (text, params = []) => (await tx.query(text, params)).rows as Record<string, unknown>[],
      exec: async (text) => { await tx.exec(text); },
    }); }),
  };
}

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
      await tx.exec(`set local role jamia_${who.role}`);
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
      `insert into jamia_auth.users(id, email, raw_app_meta_data) values ($1, $2, $3)`,
      [id, `${username}@admin.invalid`, JSON.stringify({ jm_provisioned: "true", username, full_name: `${username} test` })],
    );
    await this.root(`insert into jamia.user_roles(user_id, role_key) values ($1, $2)`, [id, designation]);
    if (designation !== "super_admin") {
      await this.root(
        `insert into jamia.user_permissions(user_id, module, action)
         select $1, t.module, t.action from jamia.role_permission_templates t
         join jamia.permissions c using (module, action)
         where t.role_key = $2 and not c.super_admin_only`,
        [id, designation],
      );
    }
    if (!opts.mustChange) await this.root(`update jamia.profiles set must_change_password = false where id = $1`, [id]);
    return id;
  }
}

export async function createDb(): Promise<Db> {
  const pg = new PGlite();
  await pgliteRunner(pg).transaction((tx) => applyMigrations(tx, loadSqlFiles(root)));
  return new Db(pg);
}
