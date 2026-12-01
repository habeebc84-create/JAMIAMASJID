"use client";
import { useState } from "react";

/** Click-to-load Google Maps embed: no request to Google until the visitor asks for the map. */
export function MapEmbed({ src, title, buttonLabel, notice }: { src: string; title: string; buttonLabel: string; notice: string }) {
  const [show, setShow] = useState(false);
  return show ? (
    <iframe src={src} title={title} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-full min-h-72 w-full rounded-xl border-0" />
  ) : (
    <div className="pattern grid h-full min-h-72 place-items-center rounded-xl border border-card-line bg-surface-2 p-6 text-center">
      <div>
        <button type="button" className="btn btn-outline" onClick={() => setShow(true)}>{buttonLabel}</button>
        <p className="mt-3 text-sm text-ink-muted">{notice}</p>
      </div>
    </div>
  );
}
