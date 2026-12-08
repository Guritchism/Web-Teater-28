"use client";

import { useEffect, useRef } from "react";

/**
 * Garis rambut 2px di puncak viewport yang menunjukkan progres gulir halaman.
 * 100% GPU-composited menggunakan `transform: scaleX()` tanpa menyentuh `width`.
 */
export function ScrollProgressHairline() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) {
      bar.style.display = "none";
      return;
    }

    let rafId: number | null = null;

    const updateProgress = () => {
      rafId = null;
      const doc = document.documentElement;
      const scrollable = doc.scrollHeight - window.innerHeight;
      const ratio =
        scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      bar.style.transform = `scaleX(${ratio})`;
    };

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateProgress);
    };

    updateProgress();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 inset-x-0 z-[3010] h-[2px] pointer-events-none"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-accent-red"
        style={{ transform: "scaleX(0)" }}
      />
    </div>
  );
}
