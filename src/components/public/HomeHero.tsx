"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ORGANIZATION_IDENTITY } from "@/data/organization";

export interface HomeHeroActiveEvent {
  title: string;
  slug: string;
  venue: string;
  nextSessionLabel: string;
  totalRemainingQuota: number;
}

export interface HomeHeroProps {
  videoSrc?: string | null;
  posterSrc: string;
  posterAlt: string;
  reelImages: string[];
  activeEvent: HomeHeroActiveEvent | null;
  slogan: string;
  tagline: string;
}

export function HomeHero({
  videoSrc = ORGANIZATION_IDENTITY.heroVideoPath,
  posterSrc = ORGANIZATION_IDENTITY.heroImagePath,
  posterAlt,
  reelImages = [],
  activeEvent,
  slogan,
  tagline,
}: HomeHeroProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const mediaLayerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);

  const safeReelImages = reelImages.length > 0 ? reelImages : [posterSrc];
  const effectiveVideoSrc =
    videoSrc?.trim() || ORGANIZATION_IDENTITY.heroVideoPath;

  const hasValidVideo = Boolean(effectiveVideoSrc && !videoFailed);
  const resolvedMode: "video" | "animation" | "image" =
    hasValidVideo && !prefersReducedMotion
      ? "video"
      : safeReelImages.length > 1 && !prefersReducedMotion
        ? "animation"
        : "image";

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setPrefersReducedMotion(mq.matches);
    syncMotion();
    mq.addEventListener("change", syncMotion);

    return () => {
      mq.removeEventListener("change", syncMotion);
    };
  }, []);

  useEffect(() => {
    if (resolvedMode !== "animation") return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % safeReelImages.length);
    }, 8500);
    return () => window.clearInterval(timer);
  }, [resolvedMode, safeReelImages.length]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || resolvedMode !== "video") return;

    void videoEl.play().catch(() => {
      // Fallback aman ke frame poster bila autoplay diblokir browser
    });
  }, [resolvedMode]);

  // Dissolve halus lapisan video saat pengguna menggulir ke bawah (GPU-only, tanpa setState)
  useEffect(() => {
    if (prefersReducedMotion) return;

    const section = sectionRef.current;
    const mediaLayer = mediaLayerRef.current;
    if (!section || !mediaLayer) return;

    let isInView = true;
    let rafId: number | null = null;

    const applyDissolve = () => {
      rafId = null;
      if (!isInView) return;
      const height = section.offsetHeight || window.innerHeight;
      const progress = Math.min(1, Math.max(0, window.scrollY / (height * 0.9)));
      const opacity = Math.max(0.18, 1 - progress * 0.82);
      const translateY = Math.round(progress * 36 * 10) / 10;
      const scale = 1 + progress * 0.04;
      mediaLayer.style.opacity = String(opacity);
      mediaLayer.style.transform = `translate3d(0, ${translateY}px, 0) scale3d(${scale}, ${scale}, 1)`;
    };

    const onScroll = () => {
      if (!isInView || rafId !== null) return;
      rafId = window.requestAnimationFrame(applyDissolve);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        isInView = entries[0]?.isIntersecting ?? false;
      },
      { threshold: 0 }
    );
    observer.observe(section);

    applyDissolve();
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      mediaLayer.style.opacity = "";
      mediaLayer.style.transform = "";
    };
  }, [prefersReducedMotion]);

  return (
    <section
      ref={sectionRef}
      aria-label="Sorotan utama UKM Teater 28"
      className="relative min-h-[100dvh] w-full overflow-hidden bg-canvas flex flex-col justify-end"
    >
      {/* Lapisan Media Video / Stage Reel / Poster */}
      <div
        ref={mediaLayerRef}
        className="absolute inset-0 will-change-transform"
      >
        {resolvedMode === "video" && effectiveVideoSrc ? (
          <video
            ref={videoRef}
            src={effectiveVideoSrc}
            poster={posterSrc}
            width={1920}
            height={1080}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            onError={() => setVideoFailed(true)}
            className="h-full w-full object-cover object-center"
          />
        ) : resolvedMode === "animation" ? (
          <div className="relative h-full w-full">
            {safeReelImages.map((src, idx) => {
              const isCurrent = idx === activeSlide;
              return (
                <div
                  key={`${src}-${idx}`}
                  aria-hidden={!isCurrent}
                  className={`absolute inset-0 transition-opacity duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${isCurrent ? "opacity-100 z-10" : "opacity-0 z-0"
                    }`}
                >
                  <Image
                    src={src}
                    alt={idx === 0 ? posterAlt : `${posterAlt}, adegan ${idx + 1}`}
                    fill
                    priority={idx === 0}
                    fetchPriority={idx === 0 ? "high" : undefined}
                    sizes="100vw"
                    className={`object-cover object-center ${isCurrent ? "stage-ken-burns" : ""
                      }`}
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <Image
            src={posterSrc}
            alt={posterAlt}
            fill
            priority
            fetchPriority="high"
            sizes="100vw"
            className="object-cover object-center"
          />
        )}
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            "linear-gradient(to top, #0C0A09 0%, rgba(12, 10, 9, 0.96) 10%, rgba(12, 10, 9, 0.78) 24%, rgba(12, 10, 9, 0.42) 45%, rgba(12, 10, 9, 0.14) 72%, rgba(12, 10, 9, 0.38) 100%)",
        }}
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-px inset-x-0 z-10 h-32 sm:h-44"
        style={{
          background:
            "linear-gradient(to top, #0C0A09 0%, #0C0A09 20%, rgba(12, 10, 9, 0.62) 58%, rgba(12, 10, 9, 0) 100%)",
        }}
      />

      <div className="relative z-20 editorial-container pt-28 pb-14 sm:pb-20 lg:pb-24">
        <div className="max-w-3xl space-y-5 lg:space-y-6">
          <h1 className="font-display font-medium text-[38px] sm:text-[54px] lg:text-[72px] leading-[1.0] tracking-[-0.025em] text-text-primary text-balance">
            {slogan}
          </h1>

          <p className="text-[15px] sm:text-base lg:text-lg leading-[1.6] text-text-primary/90 max-w-[48ch]">
            UKM Teater 28 Universitas Siliwangi. {tagline}.
          </p>

          <div className="pt-2">
            {activeEvent ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-border-control bg-canvas/95 p-4 sm:px-5 sm:py-4 max-w-2xl">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium text-accent-gold">
                    <span className="inline-block size-1.5 rounded-full bg-accent-gold" />
                    <span>Penjualan dibuka</span>
                    <span className="numeric-tabular text-text-secondary">
                      · Sisa {activeEvent.totalRemainingQuota} tiket
                    </span>
                  </div>
                  <p className="font-display font-medium text-xl sm:text-2xl leading-[1.15] text-text-primary">
                    {activeEvent.title}
                  </p>
                  <p className="text-xs leading-[1.5] text-text-secondary">
                    {activeEvent.venue || "Panggung Utama"}
                    {activeEvent.nextSessionLabel
                      ? ` · ${activeEvent.nextSessionLabel} WIB`
                      : ""}
                  </p>
                </div>

                <Link
                  href={`/event/${activeEvent.slug}`}
                  className="btn-primary-action w-full sm:w-auto shrink-0"
                >
                  Pesan tiket
                </Link>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <a href="#program" className="btn-primary-action">
                  Program kerja
                </a>
                <Link href="/tentang" className="editorial-arrow-link">
                  Profil &amp; kepengurusan
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
