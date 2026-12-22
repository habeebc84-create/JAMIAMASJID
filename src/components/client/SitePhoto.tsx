"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

/** Retry the original same-origin photo once if image optimization fails. */
export default function SitePhoto({ src, alt, unoptimized, ...props }: ImageProps) {
  const [failed, setFailed] = useState<string>();
  const canRetry = typeof src === "string" && (src.startsWith("/media/") || src.startsWith("/api/files/"));
  const original = unoptimized || (canRetry && failed === src);
  return (
    <Image {...props} src={src} alt={alt} unoptimized={original}
      onError={canRetry && !original ? () => setFailed(src) : undefined} />
  );
}
