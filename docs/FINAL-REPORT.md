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
