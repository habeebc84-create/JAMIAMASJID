/* eslint-disable @typescript-eslint/no-explicit-any -- rows are dynamic, exactly like an untyped supabase-js client */
import "server-only";
import { ensureMigrated } from "./migrate";
import { getRunner, type Row, type Tx } from "./runner";

/**
 * A small query builder with the same surface the admin pages already used
 * (from/select/eq/order/limit/maybeSingle/insert/update/delete, rpc, storage),
 * executed as plain SQL against PostgreSQL.
 *
 * Every statement runs in its own transaction with
 *   set_config('request.jwt.claims', <claims>), set_config('role', 'jamia_anon' | 'jamia_authenticated')
 * so Row Level Security, triggers and security-definer functions decide what
 * the caller may see or change — the app's own checks are a second layer.
 * The "owner" client (no role switch) is for trusted server code only: sign-in,
 * rate limiting, account creation and the first-run setup.
 *
 * Values are always sent as text parameters and cast to the column's real type
 * (read from the catalogue), and results come back through to_jsonb, so the
 * data shapes match what PostgREST returned (ISO timestamps, numbers, objects).
 */

export type Claims = { sub: string; role: "authenticated"; aal: "aal1" | "aal2"; iat: number; session_id: string };
export type DbAuth = { kind: "anon" } | { kind: "user"; claims: Claims } | { kind: "owner" };
export type DbError = { message: string; code?: string; details?: string | null; hint?: string | null };
export type DbResult<T = any> = { data: T; error: DbError | null; count?: number | null };

type Meta = {
  columns: Map<string, Map<string, string>>; // "schema.table" → column → SQL type
  functions: Map<string, { argNames: string[]; argTypes: string[]; required: number; retSet: boolean; retVoid: boolean }[]>;
};

let metaPromise: Promise<Meta> | null = null;

async function loadMeta(): Promise<Meta> {
  const runner = getRunner();
  if (!runner) throw new Error("not configured");
  return runner.transaction(async (tx) => {
    const cols = await tx.query(`
      select n.nspname || '.' || c.relname as t, a.attname as col, format_type(a.atttypid, a.atttypmod) as type
      from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
      where n.nspname in ('jamia', 'jamia_storage') and c.relkind in ('r', 'v', 'm', 'p') and a.attnum > 0 and not a.attisdropped`);
    const fns = await tx.query(`
      select p.proname as name, p.proretset as retset, t.typname as rettype, p.pronargs as nargs, p.pronargdefaults as ndefaults,
             coalesce(array_to_json(p.proargnames), '[]'::json) as argnames,
             coalesce((select json_agg(format_type(x, null) order by o) from unnest(p.proargtypes::oid[]) with ordinality as u(x, o)), '[]'::json) as argtypes
      from pg_proc p join pg_type t on t.oid = p.prorettype
      where p.pronamespace = 'jamia'::regnamespace and p.prokind = 'f'`);
    const columns: Meta["columns"] = new Map();
    for (const r of cols) {
      const t = String(r.t);
      if (!columns.has(t)) columns.set(t, new Map());
      columns.get(t)!.set(String(r.col), String(r.type));
    }
    const functions: Meta["functions"] = new Map();
    for (const r of fns) {
      const nargs = Number(r.nargs);
      const names = (Array.isArray(r.argnames) ? r.argnames : JSON.parse(String(r.argnames))) as string[];
      const types = (Array.isArray(r.argtypes) ? r.argtypes : JSON.parse(String(r.argtypes))) as string[];
      const list = functions.get(String(r.name)) ?? [];
      list.push({ argNames: names.slice(0, nargs), argTypes: types, required: nargs - Number(r.ndefaults), retSet: Boolean(r.retset), retVoid: r.rettype === "void" });
      functions.set(String(r.name), list);
    }
    return { columns, functions };
  });
}

function meta(): Promise<Meta> {
  if (!metaPromise) metaPromise = loadMeta().catch((e) => { metaPromise = null; throw e; });
  return metaPromise;
}

export function _resetMetaCache() {
  metaPromise = null;
}

const IDENT = /^[a-z_][a-z0-9_]*$/;
const q = (id: string) => {
  if (!IDENT.test(id)) throw new UserError(`invalid identifier ${id}`);
  return `"${id}"`;
};

class UserError extends Error {}

/** Collects text parameters and returns a typed SQL expression for a value. */
class Params {
  values: (string | null)[] = [];
  private push(v: string) {
    this.values.push(v);
    return `$${this.values.length}`;
  }
  value(v: unknown, type: string): string {
    if (v === null || v === undefined) return `null::${type}`;
    if (type.endsWith("[]")) {
      if (!Array.isArray(v)) throw new UserError(`expected a list for ${type}`);
      return `array(select jsonb_array_elements_text(${this.push(JSON.stringify(v))}::jsonb))::${type}`;
    }
    if (type === "json" || type === "jsonb") return `${this.push(JSON.stringify(v))}::${type}`;
    if (v instanceof Date) return `${this.push(v.toISOString())}::${type}`;
    if (typeof v === "object") return `${this.push(JSON.stringify(v))}::${type}`;
    return `${this.push(String(v))}::${type}`;
  }
  list(vs: unknown[], type: string): string {
    return `array(select jsonb_array_elements_text(${this.push(JSON.stringify(vs))}::jsonb))::${type}[]`;
  }
  text(v: string): string {
    return `${this.push(v)}::text`;
  }
}

function toError(e: unknown): DbError {
  const err = e as { message?: string; code?: string; detail?: string; hint?: string };
  return { message: String(err?.message ?? e), code: err?.code, details: err?.detail ?? null, hint: err?.hint ?? null };
}

async function begin(tx: Tx, auth: DbAuth) {
  if (auth.kind === "owner") return;
  const claims = auth.kind === "user" ? auth.claims : { role: "anon" };
  const role = auth.kind === "user" ? "jamia_authenticated" : "jamia_anon"; // database roles from 0000_platform.sql
  await tx.query(`select set_config('request.jwt.claims', $1, true), set_config('role', $2, true)`, [JSON.stringify(claims), role]);
}

/** Run raw SQL as the given caller (used by the file route and auth code). */
export async function runAs<T = Row>(auth: DbAuth, text: string, params: (string | null)[] = []): Promise<T[]> {
  const runner = getRunner();
  if (!runner) throw new Error("Database is not configured");
  await ensureMigrated();
  return runner.transaction(async (tx) => {
    await begin(tx, auth);
    return (await tx.query(text, params)) as T[];
  });
}

type Filter = (p: Params, cols: Map<string, string>) => string;
type Op = "select" | "insert" | "update" | "delete";

class Query implements PromiseLike<DbResult> {
  private op: Op = "select";
  private columns = "*";
  private returning: string | null = null;
  private filters: Filter[] = [];
  private orders: { col: string; asc: boolean; nulls?: "first" | "last" }[] = [];
  private lim: number | null = null;
  private off: number | null = null;
  private mode: "many" | "maybe" | "single" = "many";
  private countExact = false;
  private head = false;
  private payload: Row[] = [];
  private patch: Row = {};

  constructor(private auth: DbAuth, private table: string, private schema = "jamia") {}

  select(columns = "*", opts: { count?: "exact"; head?: boolean } = {}) {
    if (this.op === "select") {
      this.columns = columns;
      this.countExact = opts.count === "exact";
      this.head = Boolean(opts.head);
    } else {
      this.returning = columns;
    }
    return this;
  }
  insert(values: Row | Row[]) {
    this.op = "insert";
    this.payload = Array.isArray(values) ? values : [values];
    return this;
  }
  update(values: Row) {
    this.op = "update";
    this.patch = values;
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  upsert(): never {
    throw new Error("upsert is not supported");
  }

  private cmp(col: string, op: string, val: unknown) {
    this.filters.push((p, cols) => `${q(col)} ${op} ${p.value(val, colType(cols, col))}`);
    return this;
  }
  eq(col: string, val: unknown) { return this.cmp(col, "=", val); }
  neq(col: string, val: unknown) { return this.cmp(col, "<>", val); }
  gt(col: string, val: unknown) { return this.cmp(col, ">", val); }
  gte(col: string, val: unknown) { return this.cmp(col, ">=", val); }
  lt(col: string, val: unknown) { return this.cmp(col, "<", val); }
  lte(col: string, val: unknown) { return this.cmp(col, "<=", val); }
  ilike(col: string, pattern: string) {
    this.filters.push((p, cols) => { colType(cols, col); return `${q(col)}::text ilike ${p.text(pattern)}`; });
    return this;
  }
  in(col: string, vals: unknown[]) {
    this.filters.push((p, cols) => `${q(col)} = any(${p.list(vals, colType(cols, col))})`);
    return this;
  }
  is(col: string, val: null | boolean) {
    this.filters.push((_p, cols) => { colType(cols, col); return `${q(col)} is ${val === null ? "null" : val ? "true" : "false"}`; });
    return this;
  }
  not(col: string, op: string, val: unknown) {
    if (op === "is") {
      this.filters.push((_p, cols) => { colType(cols, col); return `${q(col)} is not ${val === null ? "null" : val ? "true" : "false"}`; });
    } else if (op === "eq") {
      this.cmp(col, "is distinct from", val);
    } else {
      throw new Error(`not(${op}) is not supported`);
    }
    return this;
  }
  order(col: string, opts: { ascending?: boolean; nullsFirst?: boolean } = {}) {
    this.orders.push({ col, asc: opts.ascending !== false, nulls: opts.nullsFirst === undefined ? undefined : opts.nullsFirst ? "first" : "last" });
    return this;
  }
  limit(n: number) {
    this.lim = Math.max(0, Math.floor(n));
    return this;
  }
  range(from: number, to: number) {
    this.off = Math.max(0, Math.floor(from));
    this.lim = Math.max(0, Math.floor(to) - this.off + 1);
    return this;
  }
  maybeSingle() { this.mode = "maybe"; return this; }
  single() { this.mode = "single"; return this; }

  private columnList(spec: string, cols: Map<string, string>): string {
    const s = spec.trim();
    if (s === "*" || s === "") return "*";
    return s.split(",").map((c) => c.trim()).filter(Boolean).map((c) => { colType(cols, c); return q(c); }).join(", ");
  }

  private build(m: Meta): { text: string; params: (string | null)[] } {
    const cols = m.columns.get(`${this.schema}.${this.table}`);
    if (!cols) throw new UserError(`relation ${this.table} does not exist`);
    const p = new Params();
    const target = `${q(this.schema)}.${q(this.table)}`;
    const where = this.filters.length ? ` where ${this.filters.map((f) => f(p, cols)).join(" and ")}` : "";
    const agg = (inner: string, list: string) =>
      `with r as (${inner}) select coalesce((select jsonb_agg(to_jsonb(x)) from (select ${list} from r) x), '[]'::jsonb) as data, (select count(*) from r) as n`;

    if (this.op === "select") {
      const list = this.columnList(this.columns, cols);
      const order = this.orders.length
        ? ` order by ${this.orders.map((o) => `${q(o.col)} ${o.asc ? "asc" : "desc"}${o.nulls ? ` nulls ${o.nulls}` : ""}`).join(", ")}`
        : "";
      if (this.orders.length) for (const o of this.orders) colType(cols, o.col);
      const page = `${this.lim !== null ? ` limit ${this.lim}` : ""}${this.off !== null ? ` offset ${this.off}` : ""}`;
      const count = this.countExact ? `(select count(*) from ${target}${where})` : "null";
      if (this.head) return { text: `select '[]'::jsonb as data, ${count} as n`, params: p.values };
      return {
        text: `select coalesce((select jsonb_agg(to_jsonb(x)) from (select ${list} from ${target}${where}${order}${page}) x), '[]'::jsonb) as data, ${count} as n`,
        params: p.values,
      };
    }
    const ret = this.returning === null ? null : this.columnList(this.returning, cols);
    let inner: string;
    if (this.op === "insert") {
      if (!this.payload.length) throw new UserError("nothing to insert");
      const keys = [...new Set(this.payload.flatMap((r) => Object.keys(r)))];
      for (const k of keys) colType(cols, k);
      const rows = this.payload.map((r) => `(${keys.map((k) => (k in r && r[k] !== undefined ? p.value(r[k], cols.get(k)!) : "default")).join(", ")})`);
      inner = `insert into ${target} (${keys.map(q).join(", ")}) values ${rows.join(", ")}`;
    } else if (this.op === "update") {
      const keys = Object.keys(this.patch).filter((k) => this.patch[k] !== undefined);
      if (!keys.length) throw new UserError("nothing to update");
      const sets = keys.map((k) => `${q(k)} = ${p.value(this.patch[k], colType(cols, k))}`).join(", ");
      inner = `update ${target} set ${sets}${where}`;
    } else {
      inner = `delete from ${target}${where}`;
    }
    // no RETURNING without .select(): like PostgREST's return=minimal, so a write
    // never also needs the row to pass the SELECT policy
    if (ret === null) return { text: inner, params: p.values };
    return { text: agg(`${inner} returning *`, ret), params: p.values };
  }

  async execute(): Promise<DbResult> {
    try {
      const runner = getRunner();
      if (!runner) return { data: null, error: { message: "Database is not configured" } };
      await ensureMigrated();
      const m = await meta();
      const { text, params } = this.build(m);
      const rows = await runner.transaction(async (tx) => {
        await begin(tx, this.auth);
        return tx.query(text, params);
      });
      const data = (rows[0]?.data ?? (this.op === "select" ? [] : null)) as any;
      const count = rows[0]?.n === null || rows[0]?.n === undefined ? null : Number(rows[0].n);
      if (this.op !== "select" && this.returning === null) return { data: null, error: null, count: null };
      const list = (Array.isArray(data) ? data : []) as Row[];
      if (this.mode === "many") return { data: this.head ? null : list, error: null, count: this.countExact ? count : null };
      if (list.length > 1) return { data: null, error: { message: "multiple rows returned", code: "PGRST116" } };
      if (this.mode === "single" && list.length === 0) return { data: null, error: { message: "no rows returned", code: "PGRST116" } };
      return { data: list[0] ?? null, error: null };
    } catch (e) {
      if (!(e instanceof UserError)) console.error("[db] query failed:", (e as { code?: string }).code ?? (e as Error).message);
      return { data: null, error: toError(e) };
    }
  }

  then<A = DbResult, B = never>(ok?: ((v: DbResult) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return this.execute().then(ok, bad);
  }
}

function colType(cols: Map<string, string>, col: string): string {
  const t = cols.get(col);
  if (!t) throw new UserError(`column ${col} does not exist`);
  return t;
}

async function rpc(auth: DbAuth, name: string, args: Row = {}): Promise<DbResult> {
  try {
    const runner = getRunner();
    if (!runner) return { data: null, error: { message: "Database is not configured" } };
    await ensureMigrated();
    const m = await meta();
    const given = Object.keys(args).filter((k) => args[k] !== undefined);
    const fn = (m.functions.get(name) ?? []).find((f) =>
      given.every((k) => f.argNames.includes(k)) &&
      f.argNames.slice(0, f.required).every((k) => given.includes(k)));
    if (!fn) throw new UserError(`function ${name} not found`);
    const p = new Params();
    const call = `jamia.${q(name)}(${given.map((k) => `${q(k)} => ${p.value(args[k], fn.argTypes[fn.argNames.indexOf(k)])}`).join(", ")})`;
    const text = fn.retVoid
      ? `select null::jsonb as data from (select ${call}) v`
      : fn.retSet
        ? `select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb) as data from ${call} as f`
        : `select to_jsonb(f) as data from ${call} as f`;
    const rows = await runner.transaction(async (tx) => {
      await begin(tx, auth);
      return tx.query(text, p.values);
    });
    return { data: (rows[0]?.data ?? null) as any, error: null };
  } catch (e) {
    if (!(e instanceof UserError)) console.error(`[db] rpc ${name} failed:`, (e as { code?: string }).code ?? (e as Error).message);
    return { data: null, error: toError(e) };
  }
}

/** Public URL for a stored file. The file route re-checks access on every request. */
export const fileUrl = (bucket: string, path: string) => `/api/files/${encodeURIComponent(bucket)}/${path.split("/").map(encodeURIComponent).join("/")}`;

function storageBucket(auth: DbAuth, bucket: string) {
  return {
    async upload(path: string, bytes: Uint8Array | ArrayBuffer | Buffer, opts: { contentType?: string; upsert?: boolean } = {}) {
      try {
        const buf = Buffer.from(bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes);
        await runAs(auth, `insert into jamia_storage.objects (bucket_id, name, mime_type, data) values ($1, $2, $3, decode($4, 'base64'))`,
          [bucket, path, opts.contentType ?? "application/octet-stream", buf.toString("base64")]);
        return { data: { path }, error: null };
      } catch (e) {
        return { data: null, error: toError(e) };
      }
    },
    async remove(paths: string[]) {
      try {
        await runAs(auth, `delete from jamia_storage.objects where bucket_id = $1 and name = any(array(select jsonb_array_elements_text($2::jsonb)))`, [bucket, JSON.stringify(paths)]);
        return { data: paths.map((name) => ({ name })), error: null };
      } catch (e) {
        return { data: null, error: toError(e) };
      }
    },
    // links are served by /api/files and re-checked on every request, so no expiry is needed
    async createSignedUrls(paths: string[], ...rest: [ttl?: number]) {
      void rest;
      try {
        const rows = await runAs<{ name: string }>(auth,
          `select name from jamia_storage.objects where bucket_id = $1 and name = any(array(select jsonb_array_elements_text($2::jsonb)))`,
          [bucket, JSON.stringify(paths)]);
        const ok = new Set(rows.map((r) => r.name));
        return { data: paths.map((path) => ({ path, signedUrl: ok.has(path) ? fileUrl(bucket, path) : null, error: ok.has(path) ? null : "not found" })), error: null };
      } catch (e) {
        return { data: [] as { path: string; signedUrl: string | null; error: string | null }[], error: toError(e) };
      }
    },
    async createSignedUrl(path: string, ttl?: number) {
      const r = await this.createSignedUrls([path], ttl);
      const url = r.data?.[0]?.signedUrl ?? null;
      return { data: url ? { signedUrl: url } : null, error: r.error ?? (url ? null : { message: "not found" }) };
    },
  };
}

export function createDbClient(auth: DbAuth) {
  return {
    from: (table: string) => new Query(auth, table),
    rpc: (name: string, args?: Row) => rpc(auth, name, args),
    storage: { from: (bucket: string) => storageBucket(auth, bucket) },
  };
}

export type DbClient = ReturnType<typeof createDbClient>;
