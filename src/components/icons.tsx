import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 20): SVGProps<SVGSVGElement> => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false,
});

export const IconDome = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 20h16M6 20v-6a6 6 0 0 1 12 0v6M12 4c-.8 1.2-.8 2 0 3 .8-1 .8-1.8 0-3ZM12 7v1M10 20v-3a2 2 0 0 1 4 0v3" /></svg>
);
export const IconPin = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
);
export const IconClock = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
);
export const IconCalendar = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M8 3v4M16 3v4M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01" /></svg>
);
export const IconHeartHand = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 10.5S8.5 8.3 8.5 6a2 2 0 0 1 3.5-1.3A2 2 0 0 1 15.5 6c0 2.3-3.5 4.5-3.5 4.5Z" /><path d="M3 15.5l3.5-2.3a3 3 0 0 1 2.4-.4l4.1 1.1a1.5 1.5 0 0 1-.8 2.9L9 16M3 20l2.5-1.5h6.8a4 4 0 0 0 2.6-1l5.1-4.4a1.5 1.5 0 0 0-2-2.2L14.5 13" /></svg>
);
export const IconPeople = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="7.5" r="2.5" /><circle cx="5.5" cy="9.5" r="2" /><circle cx="18.5" cy="9.5" r="2" /><path d="M8 19v-1.5a4 4 0 0 1 8 0V19M2.5 19v-1a3 3 0 0 1 4.5-2.6M21.5 19v-1a3 3 0 0 0-4.5-2.6" /></svg>
);
export const IconMoon = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></svg>
);
export const IconSun = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></svg>
);
export const IconCrescentStar = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M15 19.5A8 8 0 1 1 15 4.5a6.5 6.5 0 1 0 0 15Z" /><path d="m18.5 8 .7 1.6 1.8.2-1.3 1.2.4 1.8-1.6-.9-1.6.9.4-1.8-1.3-1.2 1.8-.2Z" /></svg>
);
export const IconBook = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5M12 6.5c2-1.5 5-2 8.5-1.5v13c-3.5-.5-6.5 0-8.5 1.5M12 6.5v13" /></svg>
);
export const IconImage = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="m4 17.5 4.5-4.5 4 4 2.5-2.5 4.5 4.5" /></svg>
);
export const IconInfo = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8h.01" /></svg>
);
export const IconMenu = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
);
export const IconClose = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const IconArrow = ({ size, className = "", ...p }: P) => (
  <svg {...base(size)} {...p} className={`rtl:-scale-x-100 ${className}`}><path d="M9 6l6 6-6 6" /></svg>
);
export const IconSend = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M21 3 10 14M21 3l-7 18-4-7-7-4Z" /></svg>
);
export const IconGlobe = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5Z" /></svg>
);
export const IconShield = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6Z" /><path d="m9 12 2 2 4-4" /></svg>
);

/** Brand mark: dome with minaret, drawn for this site (no third-party artwork). */
export function MosqueMark({ size = 44, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size * 0.82} viewBox="0 0 64 52" className={className} aria-hidden="true" focusable="false">
      <g fill="currentColor">
        <rect x="6" y="14" width="4" height="34" rx="1" />
        <path d="M8 4c-1.2 2-1.2 3.6 0 5 1.2-1.4 1.2-3 0-5Z" />
        <path d="M5.5 14h5l-1-4h-3Z" />
        <path d="M18 48V34h38v14Z" opacity=".9" />
        <path d="M22 34c0-10 6-15 15-18 9 3 15 8 15 18Z" />
        <path d="M37 8c-1.4 2-1.4 4 0 6 1.4-2 1.4-4 0-6Z" />
        <rect x="36.2" y="13" width="1.6" height="4" />
        <path d="M32.5 48v-7a4.5 4.5 0 0 1 9 0v7Z" fill="var(--bg)" />
        <path d="M23.5 46v-5a2.2 2.2 0 0 1 4.4 0v5ZM46.1 46v-5a2.2 2.2 0 0 1 4.4 0v5Z" fill="var(--bg)" />
        <rect x="2" y="48" width="60" height="3" rx="1" />
      </g>
    </svg>
  );
}

/** Arch path in objectBoundingBox units, shared by the clip-path and the gold outline. */
export const ARCH_PATH_BBOX =
  "M0,1 L0,0.36 C0,0.31 0.03,0.285 0.08,0.27 C0.25,0.22 0.40,0.13 0.5,0 C0.60,0.13 0.75,0.22 0.92,0.27 C0.97,0.285 1,0.31 1,0.36 L1,1 Z";
export const ARCH_PATH_100 =
  "M0,100 L0,36 C0,31 3,28.5 8,27 C25,22 40,13 50,0 C60,13 75,22 92,27 C97,28.5 100,31 100,36 L100,100";

/** One shared <clipPath> definition, rendered once in the layout. */
export function ArchDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="arch-clip" clipPathUnits="objectBoundingBox">
          <path d={ARCH_PATH_BBOX} />
        </clipPath>
      </defs>
    </svg>
  );
}

export function Lantern({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 180" className={className} aria-hidden="true" focusable="false">
      <line x1="30" y1="0" x2="30" y2="62" stroke="#b8975a" strokeWidth="1.2" />
      <g className="lantern">
        <path d="M30 62c-4 0-6 3-6 6h12c0-3-2-6-6-6Z" fill="#b8975a" />
        <path d="M18 74h24l-3-6H21Z" fill="#c9a865" />
        <rect className="lantern-glow" x="20" y="76" width="20" height="48" rx="3" fill="#f2c56b" opacity=".9" />
        <path d="M20 76h20v48H20Z M30 76v48 M20 100h20" fill="none" stroke="#a5834a" strokeWidth="1.4" />
        <path d="M16 124h28l-4 8H20Z" fill="#c9a865" />
        <path d="M26 132h8l-4 10Z" fill="#b8975a" />
        <circle cx="30" cy="100" r="22" fill="#f2c56b" opacity=".18" className="lantern-glow" />
      </g>
    </svg>
  );
}

export function Skyline({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 50" className={className} aria-hidden="true" focusable="false">
      <g fill="currentColor">
        <rect x="40" y="12" width="3" height="38" /><path d="M41.5 4c-1 1.6-1 3 0 4.2 1-1.2 1-2.6 0-4.2ZM39.5 12h4l-.6-3h-2.8Z" />
        <rect x="197" y="12" width="3" height="38" /><path d="M198.5 4c-1 1.6-1 3 0 4.2 1-1.2 1-2.6 0-4.2ZM196.5 12h4l-.6-3h-2.8Z" />
        <path d="M95 50V34c0-12 11-20 25-24 14 4 25 12 25 24v16Z" />
        <path d="M120 0c-1.2 1.8-1.2 3.6 0 5 1.2-1.4 1.2-3.2 0-5Z" />
        <path d="M70 50V40c0-6 5-10 11-12 6 2 11 6 11 12v10ZM148 50V40c0-6 5-10 11-12 6 2 11 6 11 12v10Z" />
        <rect x="0" y="48" width="240" height="2" />
      </g>
    </svg>
  );
}

/** Leafy branch for the Day hero corner (decorative). */
export function Branch({ className = "" }: { className?: string }) {
  const leaves = [
    [20, 18, -30], [38, 30, 20], [52, 20, -50], [64, 44, 30], [80, 34, -40], [90, 58, 35], [104, 50, -30], [30, 50, 60], [14, 40, -10],
  ];
  return (
    <svg viewBox="0 0 130 90" className={className} aria-hidden="true" focusable="false">
      <path d="M0 6C30 20 60 34 120 66" stroke="#4f6b3a" strokeWidth="2" fill="none" />
      {leaves.map(([x, y, r], i) => (
        <ellipse key={i} cx={x} cy={y} rx="9" ry="4.2" transform={`rotate(${r} ${x} ${y})`} fill={i % 2 ? "#5f7f3f" : "#6f9147"} opacity=".9" />
      ))}
    </svg>
  );
}
