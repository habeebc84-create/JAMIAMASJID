import Image from "next/image";
import type { MediaAsset } from "@/lib/data/types";
import { ARCH_PATH_100, IconImage } from "./icons";

type Labels = { comingSoon: string; awaitingPermission: string; credit: string };

/** Real photo when permission-cleared, otherwise a clearly-labelled placeholder. Never a stock or AI image. */
export function PhotoFill({ asset, labels, sizes, priority = false, eager = false }: { asset: MediaAsset | undefined; labels: Labels; sizes: string; priority?: boolean; eager?: boolean }) {
  if (asset?.src) {
    return (
      <Image
        src={asset.src}
        alt={asset.alt}
        fill
        sizes={sizes}
        quality={90}
        priority={priority}
        loading={priority ? undefined : eager ? "eager" : "lazy"}
        className="object-cover"
      />
    );
  }
  return (
    <div className="photo-placeholder" role="img" aria-label={`${asset?.caption ?? "Photo"}: ${labels.comingSoon}`}>
      <div className="px-6">
        <IconImage size={34} className="mx-auto mb-2 text-[#d4b477]" />
        <p className="m-0 font-display text-xl font-semibold">{labels.comingSoon}</p>
        <p className="m-0 mt-1 text-sm opacity-85">{labels.awaitingPermission}</p>
      </div>
    </div>
  );
}

export function Credit({ asset, className = "" }: { asset: MediaAsset | undefined; className?: string }) {
  if (!asset) return null;
  return (
    <p className={`m-0 text-center text-[0.8rem] italic text-ink-muted ${className}`}>
      {[asset.caption, [asset.credit, asset.creditSource?.replace(/ contribution.*/, "")].filter(Boolean).join(" • ")].filter(Boolean).join(": ")}
    </p>
  );
}

export function ArchPhoto({ asset, labels, className = "", sizes, priority, eager }: { asset: MediaAsset | undefined; labels: Labels; className?: string; sizes: string; priority?: boolean; eager?: boolean }) {
  return (
    <figure className={`arch m-0 ${className}`}>
      <svg className="arch-outline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d={ARCH_PATH_100} />
      </svg>
      <div className="arch-clip relative h-full w-full overflow-hidden">
        <div className={`arch-reveal absolute inset-0${asset?.src ? " parallax" : ""}`}>
          <PhotoFill asset={asset} labels={labels} sizes={sizes} priority={priority} eager={eager} />
        </div>
      </div>
    </figure>
  );
}
