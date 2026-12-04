# Feature review and release checks

| Area | Improvements and verification |
| --- | --- |
| Prayer times and Ramadan | Countdown distinguishes an estimated start, Adhan, and Jamaat; published times take precedence. Friday overrides are looked up for the upcoming Friday. Timetables and donation details are not replayed offline. The committee still owns timetable and Ramadan approval. |
| Events and announcements | Upcoming and ongoing events are selected before applying the list limit. Published event permalinks can be loaded independently of the list, and have language alternates. Existing publication rules remain in force. |
| Public pages, visitor info, and languages | Production canonical URLs no longer default to localhost on Vercel. Locale switching preserves the path, query, and section; blank translations fall back to available text. Telugu, Urdu, and Arabic remain marked as drafts. |
| Gallery | Localized filter labels, keyboard navigation, focus return, and announced lightbox position. Upload and publication approvals are unchanged. |
| Donations, expenses, and reports | The public offline page cannot display old payment details. No payment details, financial entries, or permissions are changed. Admin route, report, export, and database-policy checks use fixtures and PGlite. |
| Staff, permissions, and audit | Audit CSVs respect the same action, person, and table filters as the list. Audit pagination has a stable sort and does not link to an empty next page. Existing four roles and permissions are unchanged. |

## Run before merging

```sh
npm ci
npm run lint
npm test
VERCEL=1 npm run build
npm run typecheck
JM_ADMIN_FIXTURES=1 npm run start -- -p 3100
# In another terminal:
npm run e2e
```

For local Playwright runs without bundled Chromium, set `PW_CHROME` to the browser executable. Fixture mode is local only, uses synthetic records, and refuses writes. Use a separate Supabase staging project to verify account setup, publishing, uploads and signed URLs, two-person finance verification, and payment-detail revocation before enabling real staff workflows. Do not put real donor data or credentials in fixtures.
