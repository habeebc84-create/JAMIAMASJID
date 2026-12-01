import type { Metadata } from "next";
import "../globals.css";
import { fontVariables } from "@/lib/fonts";

export const metadata: Metadata = {
  title: { default: "Admin | Jamia Masjid", template: "%s | Admin | Jamia Masjid" },
  robots: { index: false, follow: false, nocache: true },
};

const themeScript = `(function(){try{var t=localStorage.getItem('jm-theme');if(t!=='day'&&t!=='night'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'night':'day'}document.documentElement.dataset.theme=t}catch(e){}})();`;

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" dir="ltr" data-theme="day" className={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="admin-shell min-h-screen bg-bg text-ink antialiased">{children}</body>
    </html>
  );
}
