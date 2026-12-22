"use client";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="nav-progress" aria-hidden="true" /> : null;
}

export function ActiveLink({ href, className, children, exact = false }: { href: string; className?: string; children: React.ReactNode; exact?: boolean }) {
  const pathname = usePathname();
  const active = exact ? pathname === href : pathname === href || pathname?.startsWith(href + "/");
  return (
    <Link prefetch={false} href={href} className={className} aria-current={active ? "page" : undefined}>
      {children}<Pending />
    </Link>
  );
}
