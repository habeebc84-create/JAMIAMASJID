import type { ModuleKey } from "@/lib/rbac";

export const ADMIN_NAV: { key: ModuleKey; label: string; href: string }[] = [
  { key: "overview", label: "Overview", href: "/admin" },
  { key: "prayer-times", label: "Prayer Times", href: "/admin/prayer-times" },
  { key: "announcements", label: "Announcements", href: "/admin/announcements" },
  { key: "events", label: "Events", href: "/admin/events" },
  { key: "education", label: "Islamic Education", href: "/admin/education" },
  { key: "community", label: "Community Services", href: "/admin/community" },
  { key: "gallery", label: "Gallery & Media", href: "/admin/gallery" },
  { key: "donations", label: "Donations", href: "/admin/donations" },
  { key: "expenses", label: "Expenses", href: "/admin/expenses" },
  { key: "committee", label: "Committee Members", href: "/admin/committee" },
  { key: "translations", label: "Translations", href: "/admin/translations" },
  { key: "content", label: "Website Content", href: "/admin/content" },
  { key: "notifications", label: "Notifications", href: "/admin/notifications" },
  { key: "security", label: "Security & Roles", href: "/admin/security" },
];
