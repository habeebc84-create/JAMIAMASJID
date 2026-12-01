import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Jamia Masjid, Devapatla",
    short_name: "Jamia Masjid",
    description: "Prayer timetable, announcements, events and directions for Jamia Masjid, Devapatla.",
    start_url: "/en",
    scope: "/",
    display: "standalone",
    background_color: "#f7f4eb",
    theme_color: "#093d32",
    lang: "en-IN",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
