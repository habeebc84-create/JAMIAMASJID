import Link from "next/link";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { PageShell } from "@/components/Section";

export default function NotFound() {
  const d = getDictionary("en");
  return (
    <PageShell>
      <h1 className="font-display text-5xl text-heading">{d.common.notFound}</h1>
      <p className="text-ink-muted">{d.common.notFoundBody}</p>
      <Link href="/en" className="btn btn-primary mt-4">{d.common.goHome}</Link>
    </PageShell>
  );
}
