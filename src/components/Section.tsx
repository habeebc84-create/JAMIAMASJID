export function SectionHeading({ eyebrow, title, id, center = false, as = "h2" }: { eyebrow?: string; title: string; id?: string; center?: boolean; as?: "h1" | "h2" }) {
  const H = as;
  return (
    <div className={`mb-6 ${center ? "text-center" : ""}`}>
      {eyebrow && <p className="eyebrow m-0 mb-1.5">{eyebrow}</p>}
      <H id={id} className={`m-0 font-display font-semibold text-heading ${as === "h1" ? "text-5xl max-sm:text-4xl" : "text-4xl max-sm:text-3xl"}`}>{title}</H>
    </div>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="card pattern pattern-sides flex items-center gap-3 px-5 py-6 text-ink-muted">
      <span aria-hidden="true" className="text-accent">◇</span>
      <p className="m-0">{children}</p>
    </div>
  );
}

export function PageShell({ children }: { children: React.ReactNode }) {
  return <div className="container-x py-12 max-sm:py-8">{children}</div>;
}
