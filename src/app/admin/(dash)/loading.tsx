export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="max-w-5xl">
      <span className="sr-only">Loading…</span>
      <div className="skeleton h-10 w-64" />
      <div className="skeleton mt-4 h-5 w-full max-w-xl" />
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="skeleton h-28" /><div className="skeleton h-28" /><div className="skeleton h-28" />
      </div>
      <div className="skeleton mt-6 h-64" />
    </div>
  );
}
