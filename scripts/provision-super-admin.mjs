#!/usr/bin/env node
/**
 * One-time creation of the FIRST Super Admin. Run it on your own computer, never in the browser:
 *
 *   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co \
 *   SUPABASE_SERVICE_ROLE_KEY=...   (Project Settings → API → service_role; keep it secret) \
 *   JM_SUPER_ADMIN_USERNAME=habeeb JM_SUPER_ADMIN_NAME="Full Name" \
 *   node scripts/provision-super-admin.mjs
 *
 * The temporary password is typed at a hidden prompt (or JM_SUPER_ADMIN_PASSWORD for CI).
 * Nothing is hardcoded and nothing is printed except the username. The account must
 * change its password at first sign-in, and two-step verification (TOTP) is required.
 * The script refuses to run if a Super Admin already exists — after that, every
 * account is created from /admin/users.
 */
import { createClient } from "@supabase/supabase-js";
import readline from "node:readline";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const username = (process.env.JM_SUPER_ADMIN_USERNAME ?? "").trim().toLowerCase();
const fullName = (process.env.JM_SUPER_ADMIN_NAME ?? "").trim();
const domain = (process.env.ADMIN_AUTH_EMAIL_DOMAIN || "staff.jamia-masjid.invalid").toLowerCase();

const fail = (m) => { console.error(`✗ ${m}`); process.exit(1); };
if (!url || !key) fail("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
if (!/^[a-z0-9](?:[a-z0-9._-]{1,30})[a-z0-9]$/.test(username)) fail("JM_SUPER_ADMIN_USERNAME: 3–32 lowercase letters, numbers, dot, dash or underscore.");
if (fullName.length < 2 || fullName.length > 120) fail("JM_SUPER_ADMIN_NAME: 2–120 characters.");

function hiddenPrompt(q) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(q)) rl.output.write(s); };
    rl.question(q, (a) => { rl.close(); process.stdout.write("\n"); resolve(a); });
  });
}

let password = process.env.JM_SUPER_ADMIN_PASSWORD;
if (!password) {
  password = await hiddenPrompt("Temporary password (hidden): ");
  const again = await hiddenPrompt("Repeat it: ");
  if (password !== again) fail("The passwords do not match.");
}
const problems = [];
if (password.length < 12) problems.push("at least 12 characters");
if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) problems.push("upper- and lower-case letters");
if (!/\d/.test(password)) problems.push("a number");
if (password.toLowerCase().includes(username)) problems.push("must not contain the username");
if (problems.length) fail(`Password needs: ${problems.join(", ")}.`);

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { count, error: countErr } = await db.from("user_roles").select("user_id", { count: "exact", head: true }).eq("role_key", "super_admin");
if (countErr) fail(`Could not read user_roles — have the migrations been applied? (${countErr.message})`);
if ((count ?? 0) > 0) fail("A Super Admin already exists. Create further accounts from /admin/users.");

const { data, error } = await db.auth.admin.createUser({
  email: `${username}@${domain}`,
  password,
  email_confirm: true,
  app_metadata: { jm_provisioned: true, username, full_name: fullName, created_by: "" },
});
password = "";
if (error || !data.user) fail(`Auth user not created: ${error?.message ?? "unknown error"}`);
const id = data.user.id;

const steps = [
  () => db.from("user_roles").insert({ user_id: id, role_key: "super_admin" }),
  () => db.from("profiles").update({ mfa_required: true, must_change_password: true }).eq("id", id),
  () => db.from("audit_logs").insert({ actor: null, action: "USER_CREATED", table_name: "profiles", record_id: id, changes: { username, designation: "super_admin", via: "provision-super-admin script" } }),
];
for (const s of steps) {
  const { error: e } = await s();
  if (e) {
    await db.auth.admin.deleteUser(id);
    fail(`Rolled back: ${e.message}`);
  }
}
console.log(`✓ Super Admin "${username}" created. Sign in at /admin/login, change the password, then set up two-step verification.`);
