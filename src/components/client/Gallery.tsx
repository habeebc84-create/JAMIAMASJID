"use client";
import Image from "./SitePhoto";
import { blurFor } from "@/lib/data/blur";
import { useEffect, useRef, useState } from "react";
import type { GalleryCategory, MediaAsset } from "@/lib/data/types";
import { IconImage } from "@/components/icons";

type Labels = {
  all: string; comingSoon: string; awaitingPermission: string; credit: string; open: string; close: string;
  prev: string; next: string; emptyCategory: string; of: string; categories: Record<GalleryCategory, string>;
};

export function Gallery({ items, labels, showFilters = true }: { items: MediaAsset[]; labels: Labels; showFilters?: boolean }) {
  const [filter, setFilter] = useState<GalleryCategory | "all">("all");
  const [index, setIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const visible = items.filter((i) => filter === "all" || i.category === filter);
  const photos = visible.filter((i) => i.src);
  const cats = Array.from(new Set(items.map((i) => i.category)));

  const show = (i: number) => setIndex(((i % photos.length) + photos.length) % photos.length);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (index !== null && !d.open && d.showModal) d.showModal();
    if (index === null && d.open) d.close();
  }, [index]);

  const current = index !== null ? photos[index] : null;

  return (
    <div>
      {showFilters && (
        <div role="group" aria-label="Filter photos" className="mb-6 flex flex-wrap gap-2">
          {(["all", ...cats] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={filter === c}
              onClick={() => setFilter(c)}
              className={`min-h-10 rounded-full border px-4 text-sm transition-colors ${filter === c ? "border-transparent bg-brand text-on-brand" : "border-line-strong text-ink hover:bg-surface-2"}`}
            >
              {c === "all" ? labels.all : labels.categories[c]}
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="text-ink-muted">{labels.emptyCategory}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">
          {visible.map((item) => {
            const photoIndex = photos.indexOf(item);
            return (
              <li key={item.id} className="gallery-tile rounded-xl border border-transparent">
                <figure className="m-0">
                  {item.src ? (
                    <button
                      type="button"
                      className="block w-full cursor-zoom-in overflow-hidden rounded-xl"
                      aria-label={`${labels.open}: ${item.caption}`}
                      onClick={(e) => { triggerRef.current = e.currentTarget; show(photoIndex); }}
                    >
                      <Image src={item.src} alt={item.alt} width={item.width ?? 800} height={item.height ?? 600} quality={85} placeholder={blurFor(item.src) ? "blur" : "empty"} blurDataURL={blurFor(item.src)} sizes="(min-width: 1280px) 292px, (min-width: 768px) 25vw, 50vw" style={{ objectPosition: item.focus ?? "50% 50%" }} className="aspect-[4/3] w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:scale-[1.03]" />
                    </button>
                  ) : (
                    <div className="photo-placeholder aspect-[4/3] overflow-hidden rounded-xl" role="img" aria-label={`${item.caption}: ${labels.comingSoon}`}>
                      <div className="px-3">
                        <IconImage size={28} className="mx-auto mb-2 text-[#d4b477]" />
                        <p className="m-0 text-sm font-semibold">{labels.comingSoon}</p>
                        <p className="m-0 text-xs opacity-85">{labels.awaitingPermission}</p>
                      </div>
                    </div>
                  )}
                  <figcaption className="mt-2 text-sm">
                    <strong className="block font-semibold text-heading">{item.caption}</strong>
                    <span className="text-ink-muted">{[item.credit ? `${labels.credit}: ${item.credit}` : "", item.creditSource].filter(Boolean).join(" · ")}</span>
                  </figcaption>
                </figure>
              </li>
            );
          })}
        </ul>
      )}

      <dialog
        ref={dialogRef}
        aria-label={current?.caption || current?.alt || labels.open}
        onClose={() => { setIndex(null); triggerRef.current?.focus(); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") show((index ?? 0) + (document.dir === "rtl" ? -1 : 1));
          if (e.key === "ArrowLeft") show((index ?? 0) + (document.dir === "rtl" ? 1 : -1));
        }}
        className="m-auto w-[min(960px,94vw)] rounded-2xl border border-card-line bg-surface p-4 text-ink backdrop:bg-[#081d18]/85"
      >
        {current && current.src && (
          <>
            <div className="sticky top-0 z-10 mb-3 flex items-center justify-between gap-3 bg-surface">
              <p className="m-0 font-display text-xl text-heading">{current.caption}</p>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setIndex(null)}>{labels.close}</button>
            </div>
            <Image
              key={current.id}
              loading="eager"
              src={current.src}
              alt={current.alt}
              width={current.width ?? 1600}
              height={current.height ?? 1200}
              sizes="(min-width: 1022px) 926px, calc(94vw - 34px)"
              quality={90}
              unoptimized={current.src.startsWith("/media/")}
              className="mx-auto h-auto max-h-[68vh] max-w-full rounded-lg object-contain"
            />
            <div className="mt-3 flex items-center justify-between gap-3 text-sm">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => show((index ?? 0) - 1)}>{labels.prev}</button>
              <span className="text-ink-muted">{(index ?? 0) + 1} {labels.of} {photos.length}{current.credit ? ` · ${labels.credit}: ${current.credit}` : ""}</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => show((index ?? 0) + 1)}>{labels.next}</button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
