import type { SiteData, MediaAsset } from "./types";

/**
 * Local fallback content, used when no database is configured.
 * VERIFIED-ONLY: everything not confirmed by the masjid committee is empty,
 * so the site shows "Timings to be confirmed" and proper empty states.
 */

/**
 * Photo register. Real photos of Jamia Masjid, Devapatla, supplied by the site owner on 1 Dec 2026
 * (files in public/media/, metadata stripped). Credits and permission state are in
 * docs/PHOTO-CREDITS.md. Do NOT point these at Google Maps URLs, stock photos or AI images.
 * Once the database is connected, published media_assets rows replace these per slot.
 */
const SUPPLIED = "";
const PERMISSION_PENDING = "";

export const MEDIA_REGISTER: MediaAsset[] = [
  {
    id: "exterior-day",
    src: "/media/exterior-day.jpg", width: 913, height: 548,
    alt: "Jamia Masjid in daylight: a pale-green building with arched windows, a white decorative parapet and two tall white minarets, seen across the paved courtyard under a cloudy sky.",
    caption: "Daytime exterior",
    category: "exterior",
    credit: "",
    creditSource: "Google Maps, June 2025",
    permission: "granted",
    slot: "hero",
    focus: "50% 28%", // keep both minaret tops inside the arch crop
  },
  {
    id: "entrance-lit",
    src: "/media/entrance-front.jpg", width: 844, height: 637,
    alt: "Steps with steel handrails rising to the lit main entrance, set in a green wall under a curved metal grille, with Urdu lettering above the arch and the prayer hall visible through the open doors.",
    caption: "Main entrance",
    category: "architecture",
    credit: SUPPLIED,
    creditSource: PERMISSION_PENDING,
    permission: "granted", // owner chose to publish now (1 Dec 2026); photographer credit still to add
    slot: "about-entrance", focus: "50% 40%",
  },
  {
    id: "gate-night",
    src: "/media/gate-night.jpg", width: 844, height: 638,
    alt: "The entrance gate at night between two slender green-and-pink towers, with the lit masjid behind it and motorbikes parked on the street outside.",
    caption: "Gate at night",
    category: "exterior",
    credit: SUPPLIED,
    creditSource: PERMISSION_PENDING,
    permission: "granted", // owner chose to publish now (1 Dec 2026); photographer credit still to add
    slot: "hero-night", focus: "50% 40%",
  },
  {
    id: "doorway-carved",
    src: "/media/doorway-interior.jpg", width: 844, height: 635,
    alt: "A polished, intricately carved wooden arch framing the doorway into the bright prayer hall, with prayer mats on the floor and a chalkboard on the wall beside it.",
    caption: "Carved wooden doorway",
    category: "interior",
    credit: SUPPLIED,
    creditSource: PERMISSION_PENDING,
    permission: "granted", // owner chose to publish now (1 Dec 2026); photographer credit still to add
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
  content: [],
  translations: {},
  committee: [],
  source: "local",
};
