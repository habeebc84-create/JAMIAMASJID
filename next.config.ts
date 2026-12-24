import type { NextConfig } from "next";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Bundled photos actually present in public/media at build time. Photos that are
// missing (e.g. not yet uploaded to the repository) fall back to the labelled placeholder
// instead of rendering a broken image.
const mediaDir = join(process.cwd(), "public", "media");
const bundledMedia = existsSync(mediaDir)
  ? readdirSync(mediaDir).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f)).map((f) => `/media/${f}`)
  : [];

const isDev = process.env.NODE_ENV !== "production";

// Content Security Policy. Next.js App Router streams inline bootstrap scripts,
// so script-src keeps 'unsafe-inline' (no nonce, which would force every page to be dynamic).
// Everything else is locked to self (uploaded files are served from /api/files) + the map embed.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "frame-src https://www.google.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  env: { JM_BUNDLED_MEDIA: bundledMedia.join(",") },
  images: {
    formats: ["image/avif", "image/webp"],
    // Bundled photos are at most 913px wide; never upscale to 3840px.
    deviceSizes: [640, 750, 828, 1080, 1200], // sources are <=913px (landing 1600): never upscale, it only blurs + slows
    imageSizes: [64, 96, 128, 256, 384],
    qualities: [75, 85, 90],
    minimumCacheTTL: 2678400, // 31 days: the photos rarely change
  },
  // the SQL migrations are read from disk on the first database request
  outputFileTracingIncludes: { "/**": ["./db/**/*.sql"] },
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
  },
  // Keep old shared preview URLs working after the generated OG route was retired.
  async rewrites() {
    return [{ source: "/:locale(en|te|ur|ar)/opengraph-image", destination: "/media/exterior-day.jpg" }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "no-store" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
