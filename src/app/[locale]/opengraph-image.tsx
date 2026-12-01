import { ImageResponse } from "next/og";

export const alt = "Jamia Masjid, Devapatla, Andhra Pradesh";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Text-only card (no photo until permissions are granted).
export default function OG() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", background: "#093d32", color: "#f7f4eb", fontFamily: "serif" }}>
        <div style={{ display: "flex", width: 860, height: 470, border: "3px solid #c5a46d", borderRadius: "430px 430px 24px 24px", flexDirection: "column", justifyContent: "center", alignItems: "center" }}>
          <div style={{ fontSize: 30, letterSpacing: 8, color: "#d4b477", textTransform: "uppercase" }}>Devapatla, Andhra Pradesh</div>
          <div style={{ fontSize: 104, marginTop: 18 }}>Jamia Masjid</div>
          <div style={{ fontSize: 36, marginTop: 14, color: "#e6dcc5" }}>Prayer times · Events · Visit</div>
        </div>
      </div>
    ),
    size,
  );
}
