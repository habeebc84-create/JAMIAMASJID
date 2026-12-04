# Photo credits & permissions register

Real photos of Jamia Masjid, Devapatla. The site owner supplied all four on 1 Dec 2026.
The files are in `public/media/`, re-encoded with no EXIF/GPS metadata. The register in code is `MEDIA_REGISTER` in `src/lib/data/seed.ts`.

**Rule from the owner's spec:** use approved original photos for production, and do not reproduce credits shown in the design mockups. Credits printed in the mockups are not used anywhere in this project.

| Slot | File | Size | Photo | Credit shown | Permission |
|---|---|---|---|---|---|
| hero (Day) | exterior-day.jpg | 913×548 | Daytime exterior | Google Maps, June 2025 (owner's own photo) | **Granted** |
| hero-night (Night) | gate-night.jpg | 844×638 | Gate at night | Supplied by the site owner | **Published at owner's request (1 Dec 2026)**; photographer credit still to add |
| about-entrance | entrance-front.jpg | 844×637 | Illuminated front entrance | Supplied by the site owner | **Published at owner's request (1 Dec 2026)**; photographer credit still to add |
| about-doorway | doorway-interior.jpg | 844×635 | Carved interior doorway | Supplied by the site owner | **Published at owner's request (1 Dec 2026)**; photographer credit still to add |

## Production safety net
`src/lib/data/media.ts` (`bundledPhotoVisible`) shows a labelled placeholder if the original file is missing, or if its permission is not marked granted on a production deployment. The four images listed above are marked granted in the register and shown on production. The three photographer credits noted above are still outstanding; add them once confirmed. Newly uploaded photos still require recorded permission before publication.

Unit test: `tests/unit/admin.test.ts` → "bundled photo production safety net". It also checks that no mockup credit is present.

## Adding photos later (admin)
Admin → Gallery & Media → Upload.
- Accepted: JPEG/PNG/WebP. The real file type is checked by its magic bytes, max 5 MB.
- The file goes to the private `media` bucket.
- Record: alt text, category, credit and permission.
- The database refuses to publish a photo unless permission = granted (trigger in `0002_security.sql`, tested in `tests/db`).

A published photo placed in a slot replaces the bundled one in that slot.

Do not use Google Maps hotlinks, scraped images, stock photos, AI images or crops of the mockups.
