import type { PrayerOverride, PrayerSchedule } from "@/lib/prayer";
import type { Locale } from "@/lib/i18n/config";

export type Localised = Partial<Record<Locale, string>>;

export type MosqueSettings = {
  ramadanMode: boolean;
  donationsEnabled: boolean;
  contactPhone: string | null;
  contactEmail: string | null;
  visitorInfo: Localised | null;
  accessibilityInfo: Localised | null;
  historyText: Localised | null;
  prayerTimesUpdatedAt: string | null;
};

export type Announcement = {
  id: string;
  title: Localised;
  body: Localised;
  priority: "normal" | "important" | "urgent";
  publishedAt: string;
  expiresAt: string | null;
  image: MediaAsset | null;
  showPopup: boolean;
  version: number;
};

export type EventCategory = "friday" | "education" | "ramadan" | "eid" | "community";
export type MosqueEvent = {
  id: string;
  slug: string;
  category: EventCategory;
  title: Localised;
  description: Localised;
  startsAt: string;
  endsAt: string | null;
  location: string | null;
};

export type ProgrammeArea = "quran" | "islamic_studies" | "programmes" | "children" | "materials";
export type EducationalProgramme = {
  id: string;
  area: ProgrammeArea;
  title: Localised;
  description: Localised;
  schedule: string | null;
  materialUrl: string | null;
};

export type ServiceArea = "welfare" | "charity" | "education_support" | "guidance" | "volunteer";
export type CommunityService = {
  id: string;
  area: ServiceArea;
  title: Localised;
  description: Localised;
  contact: string | null;
};

export type GalleryCategory = "exterior" | "interior" | "architecture" | "community" | "ramadan" | "eid";
export type PermissionStatus = "granted" | "requested" | "required";

export type MediaAsset = {
  id: string;
  /** Null until a real, permission-cleared photo is uploaded */
  src: string | null;
  width: number | null;
  height: number | null;
  alt: string;
  caption: string;
  category: GalleryCategory;
  credit: string;
  creditSource: string;
  permission: PermissionStatus;
  /** slot used by the layout (hero, about-entrance, about-doorway, hero-night, gallery) */
  slot: string | null;
  /** CSS object-position for cover crops (keeps the minarets / doorway in frame) */
  focus?: string;
};

export type DonationPurpose = { id: string; title: Localised; description: Localised };

export type VerifiedPaymentDetails = {
  accountName: string;
  upiId: string;
  qrImageUrl: string | null;
  bankDetails: string | null;
  verifiedAt: string;
};

export type PublicFinancialSummary = { start: string; end: string; donationsPaise: number; expensesPaise: number };
export type PublishedContent = {
  kind: "page" | "home" | "about" | "banner" | "seo";
  slug: string;
  locale: Locale;
  title: string;
  body: string;
  seo_title: string | null;
  seo_description: string | null;
};

export type SiteData = {
  settings: MosqueSettings;
  schedules: PrayerSchedule[];
  overrides: PrayerOverride[];
  announcements: Announcement[];
  events: MosqueEvent[];
  programmes: EducationalProgramme[];
  services: CommunityService[];
  media: MediaAsset[];
  donationPurposes: DonationPurpose[];
  payment: VerifiedPaymentDetails | null;
  financialSummaries: PublicFinancialSummary[];
  content: PublishedContent[];
  translations: Partial<Record<Locale, Record<string, string>>>;
  committee: { id: string; full_name: string; position: string }[];
  source: "database" | "local";
};
