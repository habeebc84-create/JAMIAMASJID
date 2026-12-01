# Photo credits & permissions register

No photo files are in this project yet. Every image slot shows a labelled "Photo coming soon" placeholder.
Do not use Google Maps hotlinks, scraped images, stock photos, AI images or crops of the design mockups.

| Slot | Photo | Photographer | Source | Permission |
|---|---|---|---|---|
| hero (Day) | Daytime exterior | Habeeb C | Google Maps contribution, June 2025 | Requested — Habeeb to supply the original file |
| hero-night (Night) | Gate at night | pattan mukhaid basha khan | Google Maps contribution | **Required** — not yet asked |
| about-entrance | Illuminated entrance | pattan mukhaid basha khan | Google Maps contribution | **Required** — not yet asked |
| about-doorway | Carved wooden doorway | Credit to be confirmed | Google Maps contribution | **Required** — photographer unknown |

To add a photo: admin → Gallery & Media → upload (JPEG/PNG/WebP/AVIF, ≤ 5 MB), record credit and permission, then publish
(the database refuses to publish a photo unless permission = granted). Without Supabase: put the file in `public/media/`
and set `src`, `width`, `height` on the matching entry in `src/lib/data/seed.ts` (MEDIA_REGISTER), once permission is granted.
Alt texts in MEDIA_REGISTER describe the expected photos and must be re-checked against the real files.
