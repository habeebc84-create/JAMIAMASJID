/**
 * VERIFIED facts only (supplied by the site owner, 1 Dec 2026). Do not add anything here
 * that the masjid committee has not confirmed. Unconfirmed details live in the
 * database as drafts and stay unpublished until approved.
 */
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
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
} as const;
