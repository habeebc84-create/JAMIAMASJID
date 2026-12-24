"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { IconClose } from "../icons";

export function NoticePopup({ noticeKey, expiresAt, title, close, children }: {
  noticeKey: string; expiresAt: string | null; title: string; close: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const expired = () => expiresAt && Date.parse(expiresAt) <= Date.now();
    if (!dialog?.showModal || dialog.open || expired()) return;
    try {
      if (sessionStorage.getItem("jm-notice") === noticeKey) return;
    } catch { /* Storage is optional. */ }
    dialog.showModal();
    const timer = expiresAt ? setInterval(() => {
      if (expired()) dialog.close();
    }, 10000) : undefined;
    return () => clearInterval(timer);
  }, [noticeKey, expiresAt]);

  return (
    <dialog ref={ref} aria-labelledby="popup-heading" className="notice-popup" onClose={() => {
      try { sessionStorage.setItem("jm-notice", noticeKey); } catch { /* Storage blocked. */ }
    }}>
      <div className="sticky top-0 flex items-center justify-between gap-3 bg-card p-4">
        <h2 id="popup-heading" className="font-display text-3xl font-semibold text-heading">{title}</h2>
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full border border-card-line" aria-label={close} onClick={() => ref.current?.close()}>
          <IconClose />
        </button>
      </div>
      <div className="px-5 pb-6">{children}</div>
    </dialog>
  );
}
