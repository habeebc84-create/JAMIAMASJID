# Content not yet verified

These details still need committee or translator review. Where indicated, clearly labelled estimates or draft translations may appear.

## Public site
- **Prayer times.** Committee schedules are entered in Admin → Prayer Times. Until then, the site labels calculated daily start times as estimates. Unconfirmed Jamaat and Jumu'ah times are never estimated.
- **Ramadan.** Sehri, Iftar and Taraweeh timings. The Ramadan mode toggle is in Admin → Prayer Times.
- **History.** The founding date and story are not written.
- **Contact details.** Phone, email, visitor and accessibility information.
- **Committee members.** Names, roles and consent to publish. Publishing a member without consent is blocked in the form and in the DB.
- **Activities.** No events, announcements, education programmes or community services are published.
- **Donations.** No UPI ID, QR or bank details. Donate stays "Pending verification". A second admin must verify payment details (four-eyes check in the DB).
- **Translations.** Telugu, Urdu and Arabic interface text is a DRAFT and needs a fluent reviewer. No Quranic verses or religious guidance are machine-translated or included.
- **Photos.** All four bundled photos are shown. Three photographer credits are still to add; see [the photo register](PHOTO-CREDITS.md).
- **Google Maps rating.** 4.9 from 18 reviews was seen during planning. It is intentionally NOT shown on the site.

**Verified and shown:**
- Name (EN/TE/AR).
- Address: WQ76+98M, Devapatla, Andhra Pradesh 516215.
- Coordinates: 13.9134632, 78.7607925.
- Place ID / Maps link.

## Admin
- **Fixture mode only.** The admin was tested only in fixture mode (sample accounts, every write refused) and against the database rules in PGlite.
  - It has **not** been run against a real Supabase project.
  - Untested: Supabase Auth sign-in, MFA enrolment/challenge, Auth admin calls (create user, ban, sign-out, password reset), Storage uploads and signed URLs, and the DB-backed login rate limiter.
- **No real data.** Sample users in fixture mode (`superadmin`, `imam.sample`, `treasurer.sample`, `editor.sample`, `suspended.sample`) do not exist in any database. Fixture mode switches itself off whenever Supabase is configured or the app runs on Vercel (`src/lib/admin/fixtures.ts`).
- **Finance starts empty.** There are no transactions, balances or reports. Nothing financial is seeded.

## Estimated prayer times (added 1 Dec 2026 at the owner's request, "for now")
Until the committee publishes a schedule in the admin, the site shows astronomically
calculated START times (Karachi method, Fajr/Isha 18°, Hanafi Asr) for the masjid's
coordinates, clearly labelled "Approx.". Jamaat and Jumu'ah are never estimated.
The committee should confirm the method (Hanafi vs Shafi'i Asr) and publish real
Adhan/Jamaat times, which automatically replace the estimates. The te/ur/ar wording of
the "approximate" note needs fluent review.
