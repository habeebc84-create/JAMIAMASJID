"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { IconClose, IconMenu } from "@/components/icons";

type Item = { href: string; label: string };

export function MobileMenu({ items, labels, extras }: { items: Item[]; labels: { menu: string; close: string; nav: string }; extras?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- close on route change
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const first = panelRef.current?.querySelector<HTMLElement>("a, button, select");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
      if (e.key === "Tab" && panelRef.current) {
        const f = panelRef.current.querySelectorAll<HTMLElement>("a, button, select");
        const a = f[0], b = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
        else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="grid h-11 w-11 place-items-center rounded-lg text-heading hover:bg-surface-2"
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? labels.close : labels.menu}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <IconClose size={26} /> : <IconMenu size={26} />}
      </button>
      {open && (
        <div id="mobile-menu" ref={panelRef} role="dialog" aria-modal="true" aria-label={labels.nav} className="fixed inset-x-0 top-[72px] bottom-0 z-50 overflow-y-auto bg-bg px-6 pb-28 pt-4">
          <nav aria-label={labels.nav}>
            <ul className="divide-y divide-line">
              {items.map((it) => (
                <li key={it.href}>
                  <Link prefetch={false} onNavigate={() => setOpen(false)} href={it.href} aria-current={pathname === it.href ? "page" : undefined} className="block py-3.5 font-display text-2xl text-heading">
                    {it.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-6 flex flex-wrap gap-3">{extras}</div>
          <button type="button" className="sr-only focus:not-sr-only" onClick={() => setOpen(false)}>{labels.close}</button>
        </div>
      )}
    </>
  );
}
