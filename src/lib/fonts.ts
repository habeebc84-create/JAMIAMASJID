import { Amiri, Cormorant_Garamond, Manrope, Noto_Nastaliq_Urdu, Noto_Sans_Telugu } from "next/font/google";

// Self-hosted at build time by next/font (no runtime request to Google). All five are SIL OFL 1.1.
export const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-cormorant", display: "swap" });
export const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
export const amiri = Amiri({ subsets: ["arabic"], weight: ["400", "700"], variable: "--font-amiri", display: "swap", preload: false });
export const teluguSans = Noto_Sans_Telugu({ subsets: ["telugu"], variable: "--font-telugu-sans", display: "swap", preload: false });
export const nastaliq = Noto_Nastaliq_Urdu({ subsets: ["arabic"], weight: ["400", "700"], variable: "--font-nastaliq", display: "swap", preload: false });

export const fontVariables = [cormorant, manrope, amiri, teluguSans, nastaliq].map((f) => f.variable).join(" ");
