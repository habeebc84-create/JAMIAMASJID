"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function RevealObserver() {
  const pathname = usePathname();

  useEffect(() => {
    const main = document.getElementById("main");
    if (!main) return;
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const desktop = window.matchMedia("(hover: hover) and (pointer: fine)");
    const selector = ".reveal, :is(.card, .gallery-tile):not(.reveal *)";
    const observer = "IntersectionObserver" in window && motion.matches
      ? new IntersectionObserver((entries) => {
          // Items that arrive together (a row of cards) enter one after another.
          const arriving = entries.filter((e) => e.isIntersecting)
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
          arriving.forEach(({ target }, i) => {
            const el = target as HTMLElement;
            if (!el.className.includes("reveal-delay-")) el.style.setProperty("--stagger", String(Math.min(i, 5)));
            el.classList.add("is-visible");
            observer?.unobserve(el);
          });
        }, { rootMargin: "0px 0px 36px 0px" })
      : null;

    const seen = new WeakSet<Element>();
    const observeTargets = () => {
      if (!observer) return;
      for (const target of main.querySelectorAll<HTMLElement>(selector)) {
        if (seen.has(target)) continue;
        seen.add(target);
        if (!target.classList.contains("is-visible") && target.getBoundingClientRect().top >= window.innerHeight) {
          observer.observe(target);
        }
      }
    };
    observeTargets();
    // The page body can arrive after this effect (the route's loading boundary streams it in),
    // so pick up content that is added later as well.
    const mutations = observer ? new MutationObserver(observeTargets) : null;
    mutations?.observe(main, { childList: true, subtree: true });

    const layers = [...main.querySelectorAll<HTMLElement>(".parallax")];
    let frame = 0;
    let listening = false;

    const update = () => {
      frame = 0;
      const height = window.innerHeight;
      for (const layer of layers) {
        const bounds = layer.getBoundingClientRect();
        if (!bounds.height || bounds.bottom < 0 || bounds.top > height) continue;
        const offset = (0.5 - (bounds.top + bounds.height / 2) / height) * 16;
        layer.style.setProperty("--py", `${Math.max(-8, Math.min(8, offset))}px`);
      }
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    const stopParallax = () => {
      if (!listening) return;
      listening = false;
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      for (const layer of layers) layer.style.removeProperty("--py");
    };
    const syncParallax = () => {
      if (layers.length && motion.matches && desktop.matches) {
        if (!listening) {
          listening = true;
          window.addEventListener("scroll", onScroll, { passive: true });
        }
        onScroll();
      } else {
        stopParallax();
      }
    };

    syncParallax();
    motion.addEventListener("change", syncParallax);
    desktop.addEventListener("change", syncParallax);
    return () => {
      observer?.disconnect();
      mutations?.disconnect();
      motion.removeEventListener("change", syncParallax);
      desktop.removeEventListener("change", syncParallax);
      stopParallax();
    };
  }, [pathname]);

  return null;
}
