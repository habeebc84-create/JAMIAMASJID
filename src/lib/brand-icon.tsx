import { ImageResponse } from "next/og";

// Same artwork as src/app/icon.svg, rendered to PNG at build time so the
// repository carries no binary icon files.
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#093d32"/><g fill="#d4b477" transform="translate(4 8)"><rect x="6" y="14" width="4" height="34" rx="1"/><path d="M8 4c-1.2 2-1.2 3.6 0 5 1.2-1.4 1.2-3 0-5Z"/><path d="M5.5 14h5l-1-4h-3Z"/><path d="M18 48V34h38v14Z"/><path d="M22 34c0-10 6-15 15-18 9 3 15 8 15 18Z"/><path d="M37 8c-1.4 2-1.4 4 0 6 1.4-2 1.4-4 0-6Z"/><rect x="36.2" y="13" width="1.6" height="4"/><path d="M32.5 48v-7a4.5 4.5 0 0 1 9 0v7Z" fill="#093d32"/><rect x="2" y="48" width="56" height="3" rx="1"/></g></svg>`;

const DATA_URI = `data:image/svg+xml;base64,${Buffer.from(SVG).toString("base64")}`;

export function brandIcon(px: number, opts: { maskable?: boolean } = {}) {
  // Maskable icons keep the artwork inside the central safe zone.
  const inner = opts.maskable ? Math.round(px * 0.8) : px;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#093d32" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={DATA_URI} width={inner} height={inner} alt="" />
      </div>
    ),
    { width: px, height: px },
  );
}
