"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

function BackToTopInner() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  // Jangan mengganggu tombol aksi tetap pada alur checkout / bukti transfer
  const isCheckoutFlow =
    pathname.startsWith("/event/") || pathname.startsWith("/booking/");

  useEffect(() => {
    if (isCheckoutFlow) return;

    const onScroll = () => {
      setVisible(window.scrollY > 480);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isCheckoutFlow]);

  if (isCheckoutFlow) {
    return null;
  }

  const handleScrollTop = () => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  };

  return (
    <button
      type="button"
      onClick={handleScrollTop}
      aria-label="Kembali ke atas halaman"
      className={`fixed bottom-5 right-[5vw] lg:right-6 z-40 group inline-flex items-center justify-end gap-2.5 min-w-[44px] min-h-[44px] transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        visible
          ? "opacity-100 translate-y-0 pointer-events-auto"
          : "opacity-0 translate-y-2 pointer-events-none"
      }`}
    >
      <span className="pointer-events-none hidden lg:inline-block bg-canvas px-2.5 py-1.5 border border-border-subtle text-[11px] font-medium uppercase tracking-[0.14em] text-text-primary opacity-0 translate-x-2 transition-[opacity,transform] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0">
        Kembali ke atas
      </span>
      <span
        aria-hidden="true"
        className="inline-flex size-10 items-center justify-center border border-border-strong bg-canvas text-text-primary transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:border-accent-red group-hover:bg-accent-red group-hover:text-text-primary"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M7 11.5V2.5M7 2.5L2.75 6.75M7 2.5L11.25 6.75"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="square"
          />
        </svg>
      </span>
    </button>
  );
}

export function BackToTopButton() {
  return (
    <Suspense fallback={null}>
      <BackToTopInner />
    </Suspense>
  );
}
