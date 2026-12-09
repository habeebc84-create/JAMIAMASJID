# Round 9 Dec 2026: sharing the habeeb-db Neon database

Owner's choice (20:49 IST): share the existing Neon database `habeeb-db` (also used by the Habeeb Restaurant app) instead of creating a second one.

- **Connection variables.** Vercel connected the database under the prefix `HABEEB_DB`, so there is no plain `DATABASE_URL`. `src/lib/db/runner.ts` now reads, in order, `DATABASE_URL`, `POSTGRES_URL`, `HABEEB_DB_DATABASE_URL`, `HABEEB_DB_POSTGRES_URL` (pooled URLs); `scripts/migrate.mjs` uses the same list.
- **Isolation.** Every Jamia object moved out of `public`/`auth`/`storage`/`app_meta` into `jamia`, `jamia_auth`, `jamia_storage`, `jamia_meta`; the database roles are now `jamia_anon`, `jamia_authenticated`, `jamia_service_role`. Migrations no longer grant or set default privileges in `public`. Each transaction sets `search_path` to the jamia schemas (per transaction, which works through Neon's pooler).
- **Proof.** `tests/db/shared-database.test.ts`: a database that already holds restaurant-style tables in `public` (orders, sessions, settings, stock, menu_items, with rows) is migrated by a **non-superuser owner with CREATEROLE** (Neon's default role privileges); `public` tables, columns, rows, functions, triggers, policies, RLS flags and default privileges are byte-for-byte unchanged; no Jamia role can read them; re-running is a no-op. A browser run against a PostgreSQL wire server (PGlite socket) holding restaurant tables, connected only through `HABEEB_DB_DATABASE_URL`, passed setup, sign-in, TOTP and sign-out; the restaurant rows were untouched afterwards.
- **Setup page.** With the database connected but no `ADMIN_SETUP_TOKEN`, `/admin/setup` now says "Setup token not set — add ADMIN_SETUP_TOKEN in Vercel and redeploy." A failing database check shows the Postgres error code (never a value).
- **Not tested on Neon itself** (no access from this machine): role creation by `neondb_owner` and the pooled connection.

# Round 8 Dec 2026 (late): motion + photo quality

Owner's words (22:25 IST): "add animation in website to look good and attractive, improve quality of images and push to github". CSS only (no new library, no 3D); the layout and design are unchanged.

## Motion added
- **Hero photo:** one slow Ken Burns settle (4.6 s, 9% → 0% zoom with a slight drift), then still. Day and Night heroes.
- **Geometric lattice:** a gold light passes once across the 8-point-star pattern behind the hero (2.8 s, masked to the pattern lines).
- **Reveals:** sections and cards fade up 22 px over 640 ms; items arriving together (e.g. the 5 tiles) are staggered 80 ms apart. Content stays visible without JS, with reduced motion and above the fold.
- **Hover:** cards lift 5 px with a soft shadow; buttons lift 2 px.
- **Next prayer:** the timetable cell for the next prayer gets a gold frame, gold name and one soft glow (re-checked every 30 s; Jumu'ah marks the Dhuhr cell on Fridays). The old `data-next` style was never applied before — it is now.
- **Day/Night:** the theme switch cross-fades (View Transitions where supported, colour transitions otherwise).
- **Limits:** every animation ends within 5 s (WCAG 2.2.2, tested); `prefers-reduced-motion` turns all of it off (tested).

## Photos
- Only the 4 real photos are used, unaltered: no AI, no retouching, no upscaling. The originals are ~850–940 px wide and no larger copies exist, so sharpening/upscaling would only magnify JPEG artefacts.
- Served through next/image as **AVIF/WebP at quality 85** (was 90 on the same small originals; 85 is visually identical and lighter), correct `sizes`, hero `priority`, 31-day image cache.
- **Blur placeholders:** 12-px previews generated from each photo (`src/lib/data/blur.ts`), shown while the photo loads.
- **Hero crop:** `object-position 38% 50%` keeps both minarets and the arched front in frame.
- Gallery lightbox still shows the original file (sharpest at full size).

## Fix found while measuring
- **CLS:** on loads where the page streams, the loading screen was 50 svh tall, so the footer showed on screen and then jumped when the content arrived (CLS 0.25–0.34 on about 40% of local loads). The loading screen now fills the viewport: worst CLS **0.0001** across 16 loads, all of which showed the loading screen.

## Measured (local production build, headless Chromium)
| | 1440 px | 390 px |
|---|---|---|
| LCP | ~0.7–0.8 s | ~0.6–0.7 s |
| CLS | 0.0001 | 0.0000 |
Real phones and Lighthouse on the live site were not run.

## 11 steps (this round)
| # | Step | Status |
|---|---|---|
| 1 | Ask | Done (owner's words above). |
| 2 | Understand repo | Done: existing reveal/parallax/arch code reused. |
| 3 | Research | Done: reel3_ui_motion_rules / motion foundations (short, purposeful, reduced-motion off-switch, ≤5 s). |
| 4 | Plan | Done: CSS-only, no new dependency. |
| 5 | Design | Done: gold/emerald palette kept. |
| 6 | Build | Done. |
| 7 | Effects | Done (list above). |
| 8 | Check | Done: typecheck, lint, build, vitest, Playwright incl. 7 new motion/image/perf tests, axe. |
| 9 | Security | Done: no new scripts, origins or inputs; CSP unchanged. |
| 10 | Host | Done: pushed to main → Vercel. |
| 11 | Report | Done. |

# Round 8 Dec 2026: admin moved off Supabase (plain PostgreSQL on free Neon)

The owner asked for a working admin **without Supabase** (his Supabase login was rejected and the free-project limit was an issue). The admin now runs on any PostgreSQL database — free **Neon** attached through the Vercel Marketplace sets `DATABASE_URL` — with its own sign-in. The public design is unchanged; nothing on the public pages changed.

## What changed
- **Data layer.** `postgres` (postgres.js, Unlicense) over `DATABASE_URL`/`POSTGRES_URL`. `src/lib/db/client.ts` keeps the same query style the admin pages already used (select / insert / update / delete / filters / rpc / file storage), but each statement runs in its own transaction with the signed-in user's identity set, so the **existing RLS policies and guard triggers still enforce every permission** in Postgres, as well as the server checks.
- **Migrations.** `supabase/` → `db/`. New `db/migrations/0000_platform.sql` provides the database roles, `auth.users` / `auth.sessions`, `auth.uid()` / `auth.jwt()` and `storage.objects` (files in Postgres with size/type checks). Applied automatically on the first admin request (advisory lock, `app_meta.schema_migrations`, seed re-run only when changed) or with `npm run db:migrate`.
- **Own sign-in.** scrypt password hashes (Node built-in crypto); server-side sessions (random HttpOnly Secure SameSite=Lax cookie, SHA-256 in the DB, 12 h expiry, deleted on sign-out / suspension / reset); DB-backed rate limits; forced password change; TOTP (RFC 6238, QR code, replay blocked) with aal1 → aal2 sessions.
- **First Super Admin: `/admin/setup`.** Works only while there are **zero** accounts AND the form supplies `ADMIN_SETUP_TOKEN` (24+ chars, constant-time compare, 5 tries / 15 min / IP). Creates **jmsuperadmin** with the password typed on that page, in one locked transaction; then off for good. The login page links to it only while no account exists.
- **Uploads.** Stored in Postgres (`storage.objects`) and served by `/api/files/<bucket>/<path>`, which re-checks RLS on each request (public only for published photos; receipts staff-only). No extra service or key. Keep files under ~4 MB on Vercel. `public/media` photos are unchanged.
- **Removed.** `@supabase/ssr`, `@supabase/supabase-js`, `src/lib/supabase/`, the Supabase provisioning script and bootstrap SQL, Supabase origins in the CSP.
- **No env vars:** the public site works exactly as before (calculated "Approx." times); the admin shows "Admin is not connected yet".

## The 11 compulsory steps (this round)
| # | Step | Status |
|---|---|---|
| 1 | Ask | Done. Owner's words "without supabase u add" (8 Dec 21:37 IST); username jmsuperadmin chosen by him earlier. |
| 2 | Understand repo | Done. Fresh repo copy at 426f4db; every Supabase call site mapped before changing. |
| 3 | Research | Done. Free hosting stack: Neon free via Vercel Marketplace (sets DATABASE_URL). postgres.js chosen (no native deps, pooled-endpoint safe with prepare:false). |
| 4 | Plan | Done. Keep the proven RLS rules by providing the small platform layer they need, instead of rewriting 600+ lines of security SQL. |
| 5 | Design | Done. New pages (/admin/setup, MFA QR) reuse the admin design system; public design untouched. |
| 6 | Build | Done. |
| 7 | Effects | Not needed. No visual/motion changes this round. |
| 8 | Check | Done. Typecheck, lint, build, vitest (unit + PGlite DB + app backend), Playwright fixture suite and a real-database browser suite (results below). |
| 9 | Security | Done (checks below). Neon-specific items Blocked until the owner connects Neon. |
| 10 | Host | Done for code (pushed to main → Vercel auto-deploy). **Blocked**: connecting Neon and setting ADMIN_SETUP_TOKEN need the owner's Vercel account. |
| 11 | Report | Done. This section. |

## Security checks touched this round
| # | Check | Status |
|---|---|---|
| 1 | No username enumeration | Implemented. Same message and a hash run for unknown users. |
| 3 | /admin protected server-side | Implemented. Session read on the server for every page/action; tested with a real DB. |
| 4 | Secrets server-only | Implemented. DATABASE_URL / ADMIN_SETUP_TOKEN read only in `server-only` modules; none in git. |
| 6 | Roles assigned by server | Implemented. Unchanged DB triggers + setup creates only one Super Admin, once. |
| 11 | OTP expiry + rate limits | Implemented and tested: TOTP ±1 step, no reuse; login/MFA/setup rate limits in the DB. |
| 12 | RLS on | Implemented and tested (PGlite + wire-protocol server). **Blocked**: running on Neon is the owner's step. |
| 13 | .env protected | Implemented. `.env.example` lists names only. |
| 14 | Safe file uploads | Implemented: magic-byte check, size/type limits in the DB, RLS on reads. Upload → publish not yet clicked through on a real DB. |

## Results (8 Dec 2026)
- **Typecheck**: clean. **Lint**: 0 errors, 0 warnings. **Build** (Next 16.4.6, no env vars): succeeded.
- **Vitest: 125 passed** (4 files): prayer logic, admin rules, Postgres RLS + triggers (35), and the new app backend (17: setup rules incl. a concurrent double-submit, scrypt, RFC 6238 TOTP vectors + replay, sessions + revocation, query builder as anon / staff / owner, RPCs, file storage RLS, migration idempotency).
- **Playwright, fixture mode: 40 passed** (public site + admin; 4 skipped = the live-DB spec).
- **Playwright, real database: 4 passed** (`e2e/live-db.spec.ts`, production build against an empty PostgreSQL wire-protocol server — PGlite socket server): auto-migration → setup refuses a wrong token → creates jmsuperadmin → page switched off → wrong password refused → sign-in (HttpOnly, SameSite=Lax cookie) → users / prayers / audit log (LOGIN row) → sign-out → TOTP required → wrong code refused → right code → Super Admin creates an Editor → Editor forced to change password → Editor reaches Gallery, is refused Users and Donations.
- `npm run db:migrate` against the same server: applied all 5 files, second run "already up to date".
- A real bug was found and fixed by the wire-protocol test (PGlite in-process had hidden it): postgres.js double-encoded JSON parameters; every parameter is now sent as text and cast in SQL.

**Not tested:** Neon itself (network, its role privileges for `0000_platform.sql`, cold starts), Vercel's bundling of `db/*.sql` on a real deploy with a database, donation two-person verify / receipt upload / photo publish clicked through on a real DB, real phones.

---

*The sections below describe the 1 Dec round. Where they mention Supabase, this round replaced it.*

# Final report: Jamia Masjid, Devapatla (photos + 4-role admin + playbook pass)

Date: 1 Dec 2026 (IST). **Nothing in this round has been pushed or deployed.** The live repo/Vercel is still at the earlier pushed commits (d19fd49a / 5b340d20). All work is local in `~/workspace/jamia-masjid`.

## What was done
### A. Real photos
- Four photos supplied by the site owner are in `public/media/`. They were re-encoded with no EXIF/GPS.
- They are used in the hero (Day = his own exterior photo, Night = gate at night) and on the About page (entrance, doorway).
- Each photo has written alt text and a credit + permission register (`MEDIA_REGISTER`, docs/PHOTO-CREDITS.md).
- The credits printed in the mockups are **not** reproduced. A unit test fails if that name ever appears.
- Production safety net: the three photos still awaiting photographer permission switch to the labelled placeholder on a production deployment, until their permission is recorded as granted. They still show locally and on previews.

### B. Multi-role admin (owner's 15-section spec)
- **Roles.** Super Admin / Imam / Treasurer / Editor. A designation is only a permission template. Per-user permissions use the actions View, Create, Edit, Delete, Approve, Publish and Export, with Select All / Deselect All / Apply Role Template. User Management, Permissions, Security & Settings and Audit Logs are Super-Admin-only and locked in the matrix.
- **Routes.** /admin/login (+ change-password, mfa), /admin (overview + global search), prayers (+ Ramadan mode), donations, expenses, reports, gallery, content, events, announcements, users, permissions, audit-logs, settings, and /admin/export/[kind] (CSV + print-to-PDF report).
- **Login.** Username + password. The username maps to an internal Supabase Auth e-mail on the server.
  - The error is generic, so it never reveals whether a username exists.
  - Rate limits: 20 attempts / IP and 5 / username per 15 minutes.
  - New accounts get a temporary password and must change it at first sign-in. TOTP two-step verification is available.
  - No plaintext passwords are stored or displayed. There are no hardcoded passwords: the first Super Admin is made by `scripts/provision-super-admin.mjs` with a hidden prompt.
- **Enforcement.** Every page, action and export checks permission on the server, and Postgres enforces it again (RLS + guard triggers in `supabase/migrations/0002_security.sql`). Hiding a sidebar item is not the only protection.
- **Finance.**
  - Append-only. Corrections and voids keep the original row.
  - A different person must verify a donation or expense.
  - Receipts go to a private bucket.
  - Reports are generated only from recorded rows, then approved and published as separate steps.
  - **No fake transactions or balances**: finance starts empty.
- **Audit log.** Covers every change, plus login/logout/export/MFA, with filters and CSV export.
- **Look.** The owner's palette (#093D32 / #F7F4EB / #C5A46D / #10251F / #FFFFFF) in Day and Night.
- **Public site.** Not redesigned. The only public changes are the photos plus the accessibility fixes in C.

### C. Cinematic Web Design Playbook: what was applied
Applied, where it fits a masjid site without a redesign:
- **§1 anti-generic rules.** Already met: no fake metrics, reviews or logos (the Google rating is deliberately not shown), and real photos instead of stock.
- **§2 lightest implementation.** Already met: CSS + IntersectionObserver reveals and a small rAF parallax. No GSAP, 3D, video or shaders are added; they would not earn their cost here.
- **§3 assets.** Real photos kept clean, with no text burned in and all UI text in HTML.
- **§7 release checklist.** Three fixes:
  - **The page now reads without JavaScript.** Reveal-hidden text used to stay invisible with JS off; the hidden state now applies only after the head script runs. This is tested.
  - **Automatic motion stops within 5 s (WCAG 2.2.2).** The lantern sway/glow now runs twice instead of forever, and the 160 s background pattern drift is now a 4.5 s settle. This is tested.
  - **360 px and 1024 px widths were added** to the overflow test. 390/768/1440 were already covered.
  - **Removed `src/app/[locale]/loading.tsx`** (a one-line "Loading…" fallback). It made Next stream every public page inside a hidden boundary, so with JavaScript off the page body stayed invisible. Pages are static, so nothing is lost.

Not applied, on purpose:
- 3D, shader and particle sections (§6);
- scroll-scrubbed film (§3/§5);
- pinned scenes;
- the 36 prompts as-is (§8).

These would be a redesign, which the spec forbids, and they add weight on low-end phones.

## The 11 compulsory steps
| # | Step | Status |
|---|---|---|
| 1 | Ask | Done. Spec, photos and playbook received 1 Dec 15:30 IST. Missing facts are listed below instead of guessed. |
| 2 | Understand repo | Done. The local project was mapped before changes. The old JAMIAMASJID repo failed the execution-risk check and was not run or used. |
| 3 | Research | Done. The owner's spec, mockups and playbook were used as the references. No template was copied. |
| 4 | Plan | Done. Modules × actions permission model; 2 migrations; route list from the spec. |
| 5 | Design | Done. Owner palette, Day/Night, existing design system reused for admin. |
| 6 | Build | Done. Real working admin. Writes are refused only in fixture mode. |
| 7 | Effects | Done. Playbook pass: lighter motion, auto-stop, no-JS safe, reduced motion respected. |
| 8 | Check | Done. Typecheck, lint, build, unit + DB tests and browser tests (results below). |
| 9 | Security | Done (14 checks below). Live-Supabase items are Blocked. |
| 10 | Host | **Blocked.** No push or deploy word for this round. The Vercel project showed a 404 after the earlier switch, and the Vercel connector returns 403 on that team. |
| 11 | Report | Done. This file. |

## 14 security checks
| # | Check | Status |
|---|---|---|
| 1 | No username enumeration | Implemented. Generic error for unknown users; e2e tested. |
| 2 | No IDOR | Implemented. RLS + server checks on every row; PGlite tests. |
| 3 | /admin protected server-side | Implemented. Route guards per role; e2e tested (allowed/denied routes, exports 401/403). |
| 4 | API keys server-only | Implemented. Service-role key used only in `server-only` modules; never `NEXT_PUBLIC_`. |
| 5 | AI prompt-injection guards | Not needed. No AI features. |
| 6 | Roles assigned by server | Implemented. Only a Super Admin can change roles or permissions; DB triggers block self-escalation; tested. |
| 7 | Prices from the database | Not needed (no shop). Finance totals come only from DB RPCs. |
| 8 | Payment signatures verified | Not needed. No online payments; UPI details are display-only after two-person verification. |
| 9 | Coupons applied atomically | Not needed. |
| 10 | Quantity validation | Implemented. Amounts must be > 0 (Zod + DB check); unit tested. |
| 11 | OTP expiry + rate limits | Implemented and tested: login rate limits (e2e: the 6th bad attempt is refused). **Blocked**: TOTP expiry/challenge needs a real Supabase project. |
| 12 | Supabase RLS on | Implemented in migrations and tested in PGlite. **Blocked**: applying it to a real project is the owner's step (docs/SETUP.md). |
| 13 | .env protected | Implemented. `.env*` git-ignored except `.env.example`; no secrets in code. |
| 14 | Safe file uploads | Implemented: magic-byte type check, 5 MB limit, private buckets; unit tested. **Blocked**: live Storage untested. |

Also present: CSP with `frame-ancestors 'none'`, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, and noindex on /admin.

## 20-point SEO check
| # | Item | Status |
|---|---|---|
| 1 | HTML rendered without JS | Pass (SSR/static; no-JS test) |
| 2 | Real site title | Pass |
| 3 | Unique title per page | Pass |
| 4 | Meta descriptions | Pass |
| 5 | sitemap.xml | Pass |
| 6 | Real paths (no hash URLs) | Pass |
| 7 | Real `<a href>` links | Pass |
| 8 | One H1 per page | Pass |
| 9 | Alt text | Pass (written for the real photos) |
| 10 | Image weight | Pass (photos 72–95 KB, served via next/image) |
| 11 | No Lorem Ipsum | Pass (unconfirmed content is shown as "to be confirmed") |
| 12 | Real 404 | Pass (/en/does-not-exist returns HTTP 404) |
| 13 | Previews/admin noindex | Pass for /admin (meta + X-Robots-Tag). Vercel preview noindex not verified. |
| 14 | www vs non-www | N/A (no custom domain yet) |
| 15 | Canonical tags | Pass (with hreflang en/te/ur/ar) |
| 16 | JSON-LD schema | Pass |
| 17 | Real separate pages | Pass (11 pages × 4 languages) |
| 18 | AI crawlers allowed | Pass (robots allows all; only /admin disallowed) |
| 19 | Google Search Console | Blocked. The owner must verify it with his own Google account after going live. |
| 20 | Backlinks | Blocked (off-site work: Google Business Profile, local directories). |

## Skills used
- website_build_engineering (master workflow, 14 security checks), the skills cheat sheet (11 steps, SEO list);
- reel3_ecc_security_review / security_and_hardening, reel3_ecc_postgres_patterns, reel3_ecc_api_design;
- reel3_ecc_nextjs_turbopack, reel3_ecc_react_patterns, reel3_ecc_typescript_patterns;
- reel3_ecc_tdd_workflow, reel3_ecc_e2e_testing, reel3_ecc_verification_loop;
- reel3_ecc_accessibility / frontend_a11y, reel3_ui_motion_rules + reel3_ecc_motion_foundations (motion fixes), claudeseo_seo_technical.

Skipped on purpose:
- the cinematic 3D stack, GSAP and Lenis: not needed, and the spec forbids a redesign;
- shadcn and Magic UI: the existing design system was reused;
- photo_video_editing: never used for websites.


## What the site owner must supply or do
1. Photographer permission (and the exact credit name) for the gate-night, front-entrance and interior-doorway photos.
2. Committee-approved daily prayer + Jamaat times and Jumu'ah time. Ramadan times when relevant.
3. A Supabase project and the steps in docs/SETUP.md:
   - turn sign-up off and TOTP on;
   - put the service-role key in the host env himself, never in chat;
   - run the provisioning script once.
4. Verified donation details (UPI/bank), checked by two committee members in admin.
5. A fluent review of the Telugu, Urdu and Arabic text.
6. History, contact details and committee members (with consent).
7. An explicit word to push this round to JAMIAMASJID and deploy. The Vercel 404 from the earlier switch is still unresolved (outcome of his own fix unknown).

## Results (final run, 1 Dec 2026 ~17:05 IST)
- **Typecheck** (`tsc --noEmit`): clean.
- **Lint** (`eslint`): 0 errors, 0 warnings.
- **Build** (`next build`, Next 16.4.6): succeeded.
- **Unit + DB tests** (vitest): **95 passed**, 3 files: prayer logic, admin rules/permissions/validation/CSV/images/photo safety net, and Postgres RLS + triggers in PGlite.
- **Browser tests** (Playwright, Chromium 1248, server in fixture mode): **38 passed, 0 failed**. They cover:
  - the public site in 4 languages, Day/Night, 360/390/768/1024/1440 px;
  - axe WCAG 2.2 AA;
  - JavaScript-disabled reading;
  - no endless motion;
  - security headers;
  - admin route guards for each role;
  - sidebar by permission;
  - export 401/403/200;
  - the permission matrix;
  - create-user validation;
  - login rate limit;
  - admin axe in Day + Night;
  - phone 390 menu;
  - search.
- **Screenshots:** `screenshots/` (public site) and `screenshots/admin/` (admin per role).

**Not tested:**
- a real Supabase project (Auth, MFA, Auth admin calls, Storage, DB-backed rate limiter);
- real phones;
- Lighthouse/field Core Web Vitals.
