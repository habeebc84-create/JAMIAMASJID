import type { SiteData, MediaAsset } from "./types";

/**
 * Local fallback content, used when Supabase is not configured.
 * VERIFIED-ONLY: everything not confirmed by the masjid committee is empty,
 * so the site shows "Timings to be confirmed" and proper empty states.
 */

/**
 * Photo register. `src` stays null until the photographer's permission is granted
 * and the original file is uploaded (see docs/PHOTO-CREDITS.md). Do NOT point these
 * at Google Maps URLs, stock photos or AI images.
 */
export const MEDIA_REGISTER: MediaAsset[] = [
  {
    id: "exterior-day",
    src: null, width: null, height: null,
    alt: "Jamia Masjid's green facade and two slender minarets in daylight.",
    caption: "Daytime exterior",
    category: "exterior",
    credit: "Habeeb C",
    creditSource: "Google Maps contribution, June 2025",
    permission: "requested",
    slot: "hero",
  },
  {
    id: "entrance-lit",
    src: null, width: null, height: null,
    alt: "Steps leading up to the illuminated green entrance with arched metal grilles.",
    caption: "Illuminated entrance",
    category: "architecture",
    credit: "pattan mukhaid basha khan",
    creditSource: "Google Maps contribution",
    permission: "required",
    slot: "about-entrance",
  },
  {
    id: "gate-night",
    src: null, width: null, height: null,
    alt: "The entrance gate and its two decorative towers lit up after dark.",
    caption: "Gate at night",
    category: "exterior",
    credit: "pattan mukhaid basha khan",
    creditSource: "Google Maps contribution",
    permission: "required",
    slot: "hero-night",
  },
  {
    id: "doorway-carved",
    src: null, width: null, height: null,
    alt: "Carved wooden frame around the doorway into the prayer hall.",
    caption: "Carved wooden doorway",
    category: "interior",
    credit: "Credit to be confirmed",
    creditSource: "Google Maps contribution",
    permission: "required",
    slot: "about-doorway",
  },
];

export const LOCAL_DATA: SiteData = {
  settings: {
    ramadanMode: false,
    donationsEnabled: false,
    contactPhone: null,
    contactEmail: null,
    visitorInfo: null,
    accessibilityInfo: null,
    historyText: null,
    prayerTimesUpdatedAt: null,
  },
  schedules: [],
  overrides: [],
  announcements: [],
  events: [],
  programmes: [],
  services: [],
  media: MEDIA_REGISTER,
  donationPurposes: [],
  payment: null,
  financialSummaries: [],
  source: "local",
};
