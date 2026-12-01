import { SITE } from "@/lib/site";

/** schema.org Mosque with ONLY verified facts (no rating, phone, hours or founding date). */
export function JsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@type": "Mosque",
    name: SITE.name,
    alternateName: [SITE.nameTe, SITE.nameAr],
    url: SITE.url,
    address: {
      "@type": "PostalAddress",
      streetAddress: SITE.plusCode,
      addressLocality: SITE.locality,
      addressRegion: SITE.region,
      postalCode: SITE.postalCode,
      addressCountry: SITE.countryCode,
    },
    geo: { "@type": "GeoCoordinates", latitude: SITE.geo.lat, longitude: SITE.geo.lng },
    hasMap: SITE.mapsUrl,
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
