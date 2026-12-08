"use client";

import { useEffect, useRef, useState } from "react";

interface StanislavskiSpotlightProps {
  translation: string;
  author: string;
}

const QUOTE_PHRASES = [
  { text: "“Love ", highlight: false },
  { text: "the art in yourself,", highlight: true },
  { text: " not yourself", highlight: false },
  { text: " in the art.”", highlight: false },
] as const;

/**
 * Scroll Spotlight untuk Kutipan Konstantin Stanislavski.
 * Mengubah opasitas frasa secara halus (compositor-only `opacity`) saat memasuki tengah viewport,
 * dengan fallback penuh `opacity: 1` pada `prefers-reduced-motion: reduce`.
 */
export function StanislavskiSpotlight({
  translation,
  author,
}: StanislavskiSpotlightProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [litCount, setLitCount] = useState<number>(QUOTE_PHRASES.length);

  useEffect(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) {
      return;
    }

    const section = sectionRef.current;
    if (!section) return;

    const initTimer = window.setTimeout(() => setLitCount(1), 0);

    const observer = new IntersectionObserver(
      (entries) => {
        const ratio = entries[0]?.intersectionRatio ?? 0;
        if (ratio >= 0.7) {
          setLitCount(4);
        } else if (ratio >= 0.5) {
          setLitCount(3);
        } else if (ratio >= 0.3) {
          setLitCount(2);
        } else if (ratio > 0.08) {
          setLitCount(1);
        }
      },
      {
        threshold: [0.08, 0.3, 0.5, 0.7, 0.9],
      }
    );

    observer.observe(section);
    return () => {
      window.clearTimeout(initTimer);
      observer.disconnect();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="Kutipan Konstantin Stanislavski"
      className="bg-surface-alt border-y border-border-subtle py-24 lg:py-36"
    >
      <div className="editorial-container">
        <div className="max-w-[820px] mx-auto text-center space-y-6">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-text-secondary">
            Etos Keaktoran
          </p>

          <blockquote className="text-balance font-display italic font-normal text-[28px] sm:text-[36px] lg:text-[48px] leading-[1.24] tracking-[-0.01em]">
            {QUOTE_PHRASES.map((phrase, idx) => {
              const isLit = idx < litCount;
              return (
                <span
                  key={phrase.text}
                  className={`transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    phrase.highlight ? "text-accent-gold" : "text-text-primary"
                  } ${isLit ? "opacity-100" : "opacity-25"}`}
                >
                  {phrase.text}
                </span>
              );
            })}
          </blockquote>

          <p className="text-sm lg:text-[15px] text-text-secondary max-w-lg mx-auto">
            “{translation}”
          </p>

          <p className="pt-1 text-xs font-medium text-accent-gold">
            {author}
          </p>
        </div>
      </div>
    </section>
  );
}
