# Setup: connecting a real Supabase project

None of these steps has been carried out yet. They are for the site owner to do himself, because they involve his accounts and secrets.

## 1. Project
- Create a Supabase project.
  - The owner's two free Supabase projects may already be in use. If so, decide between a third project, an upgrade, or Neon + a separate auth provider.
  - Neon would need code changes: Auth and Storage here are Supabase's.
- Region: closest to India (e.g. Mumbai `ap-south-1`).

## 2. Database
In the SQL editor, run in order:
1. `supabase/migrations/0001_schema.sql`: tables, enums, the `media` and `finance` private storage buckets.
2. `supabase/migrations/0002_security.sql`: RLS, guard triggers, audit triggers, RPCs.
3. `supabase/migrations/0003_public_content_access.sql` grants Data API access under the existing RLS rules and protects committee contact details. Apply this file to an existing installation after the first two migrations.
4. `supabase/seed.sql`: role templates and empty settings only. It contains **no** people, times or money.

## 3. Authentication settings
- Authentication → Providers → Email:
  - **disable "Allow new users to sign up"** (there is no public registration);
  - keep "Confirm email" off, because the internal addresses are not real mailboxes.
- Authentication → Multi-Factor: **enable TOTP**.
- Authentication → URL configuration: Site URL = the live site URL.
- Leave Supabase's built-in rate limits on.

## 4. Environment variables (host + `.env.local`)
| Name | Where it comes from | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | the live URL | no |
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API | no |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project Settings → API Keys | public by design (RLS protects data) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Legacy alternative to the publishable key | public by design (RLS protects data) |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API → service_role | **YES — server only, never `NEXT_PUBLIC_`, never in chat or git** |
| `ADMIN_AUTH_EMAIL_DOMAIN` | keep `staff.jamia-masjid.invalid` | no |

## 5. First Super Admin (once, on your own computer)
```bash
NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
JM_SUPER_ADMIN_USERNAME=yourname JM_SUPER_ADMIN_NAME="Your Full Name" \
node scripts/provision-super-admin.mjs
```
How the script works:
- It prompts for a temporary password with hidden input.
- It refuses to run if a Super Admin already exists.
- It rolls back if any step fails.

Then:
1. Sign in at `/admin/login`.
2. Change the password.
3. Set up two-step verification.

## 6. Other accounts
Create them in Admin → Users & Roles. Each one gets:
- a role template;
- a temporary password, which must be changed at first sign-in.

Adjust each person's permissions in Admin → Permissions.

## 7. Content the committee must supply
Admin → Prayer Times, Content, Gallery, Donations settings. See docs/UNVERIFIED-CONTENT.md.

## Publishing website content

- In Website Content, use **home** or **about** for blocks on those pages, **banner** for a site-wide notice, or **page** for a shareable URL such as `/en/info/visitor-guide`.
- Use **seo** with a route slug such as `home`, `about`, `prayer-times` or `info-visitor-guide` to set the search title and description. Publish each language separately.
- Translation keys match existing interface labels, for example `prayer.title`. A changed public translation requires Approve and Publish permissions.
- The About page shows committee members' names and positions once consent and publication are recorded.
- The Donate page shows aggregate figures from approved, published reports when the public financial summary setting is enabled.

## Backups and restore
- Database → Backups: check that daily backups are on. The free tier keeps a short history; check the current limits on Supabase's pricing page.
- To restore: Database → Backups → choose a point → Restore. This replaces the database, so export the audit log and finance CSVs first (Admin → Reports / Audit Logs → Export).
- Storage files are **not** included in database backups. Download the `media` and `finance` buckets periodically.

## Before going live: test against the real project
These have only been checked in fixture mode or PGlite:
- sign-in;
- forced password change;
- TOTP enrolment and challenge;
- create, suspend and reactivate a user;
- record + verify a donation as two different people;
- a receipt upload;
- photo upload → publish (should be refused until permission = granted);
- the audit log entries for each of the above.
