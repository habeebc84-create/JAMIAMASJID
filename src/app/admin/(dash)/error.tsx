"use client";
export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="card max-w-xl p-6">
      <h1 className="m-0 font-display text-3xl text-heading">Something went wrong</h1>
      <p className="text-ink-muted">This page could not be loaded. Nothing was changed. Try again, and tell the Super Admin if it keeps happening.</p>
      <button type="button" onClick={reset} className="btn btn-primary btn-sm">Try again</button>
    </div>
  );
}
