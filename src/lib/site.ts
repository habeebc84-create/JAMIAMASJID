/**
 * VERIFIED facts only (supplied by the site owner, 1 Dec 2026). Do not add anything here
 * that the masjid committee has not confirmed. Unconfirmed details live in the
 * database as drafts and stay unpublished until approved.
 */
const productionSite = "https://jamiamasjid-swart.vercel.app";

function siteOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    const url = new URL(configured);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
      throw new Error("NEXT_PUBLIC_SITE_URL must be an HTTP(S) site URL without credentials.");
    }
    if (process.env.VERCEL !== "1" || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
      return url.origin;
    }
  }
  return process.env.VERCEL === "1" ? productionSite : "http://localhost:3000";
}

export const SITE = {
  name: "Jamia Masjid",
  nameTe: "జామియా మాస్జిద్",
  nameAr: "جامع مسجد",
  category: "Mosque",
  locality: "Devapatla",
  region: "Andhra Pradesh",
  postalCode: "516215",
  country: "India",
  countryCode: "IN",
  plusCode: "WQ76+98M",
  address: "WQ76+98M, Devapatla, Andhra Pradesh 516215, India",
  geo: { lat: 13.9134632, lng: 78.7607925 },
  placeId: "ChIJoYEWxOj7sjsRZYf4fEDm-0c",
  mapsUrl:
    "https://www.google.com/maps/search/?api=1&query=Jamia%20Masjid%20Devapatla&query_place_id=ChIJoYEWxOj7sjsRZYf4fEDm-0c",
  directionsUrl:
    "https://www.google.com/maps/dir/?api=1&destination=Jamia%20Masjid%20Devapatla&destination_place_id=ChIJoYEWxOj7sjsRZYf4fEDm-0c",
  mapsEmbedUrl:
    "https://www.google.com/maps?q=13.9134632,78.7607925&z=17&output=embed",
  timeZone: "Asia/Kolkata",
  url: siteOrigin(),
} as const;

/** Social/link preview image: the real daytime exterior photo (permission granted). */
export const OG_IMAGE = {
  url: new URL("/media/exterior-day.jpg", SITE.url).href,
  type: "image/jpeg",
  width: 913,
  height: 548,
  alt: "Jamia Masjid, Devapatla, Andhra Pradesh",
} as const;
