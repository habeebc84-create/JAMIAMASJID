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
    const targets = main.querySelectorAll<HTMLElement>(".reveal, :is(.card, .gallery-tile):not(.reveal *)");
    const observer = "IntersectionObserver" in window && motion.matches
      ? new IntersectionObserver((entries) => {
          for (const { isIntersecting, target } of entries) {
            if (!isIntersecting) continue;
            target.classList.add("is-visible");
            observer?.unobserve(target);
          }
        }, { rootMargin: "0px 0px 36px 0px" })
      : null;

    if (observer) {
      for (const target of targets) {
        if (!target.classList.contains("is-visible") && target.getBoundingClientRect().top >= window.innerHeight) {
          observer.observe(target);
        }
      }
    }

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
      motion.removeEventListener("change", syncParallax);
      desktop.removeEventListener("change", syncParallax);
      stopParallax();
    };
  }, [pathname]);

  return null;
}
