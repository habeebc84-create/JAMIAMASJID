import type { MediaAsset } from "./types";

/**
 * Safety net for bundled photos: on a PRODUCTION deployment, a bundled photo whose
 * photographer permission is not recorded as "granted" is replaced by the labelled
 * placeholder. Local builds and preview deployments still show it so the committee
 * can review the layout. (Uploaded photos are already protected by the database:
 * they cannot be published without granted permission.)
 */
export function bundledPhotoVisible(
  m: MediaAsset,
  env: string | undefined = process.env.VERCEL_ENV,
  present: string | undefined = process.env.JM_BUNDLED_MEDIA,
): MediaAsset {
  // A bundled photo whose file is not in public/media at build time shows the placeholder.
  // (`present` is undefined only outside a Next.js build, e.g. unit tests.)
  if (m.src && m.src.startsWith("/media/") && present !== undefined && !present.split(",").includes(m.src)) {
    return { ...m, src: null };
  }
  if (m.permission === "granted" || env !== "production") return m;
  return { ...m, src: null };
}
