"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function ActiveLink({ href, className, children, exact = false }: { href: string; className?: string; children: React.ReactNode; exact?: boolean }) {
  const pathname = usePathname();
  const active = exact ? pathname === href : pathname === href || pathname?.startsWith(href + "/");
  return (
    <Link prefetch={false} href={href} className={className} aria-current={active ? "page" : undefined}>
      {children}
    </Link>
  );
}
