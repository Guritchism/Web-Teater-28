"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";

export interface EditorialGalleryPhoto {
  src: string;
  alt: string;
  caption: string;
  year?: number;
  slug?: string;
}

interface EditorialGallerySectionProps {
  photos: EditorialGalleryPhoto[];
}

/**
 * Galeri Dokumentasi Pementasan Pilihan dengan ritme editorial asimetris 12-kolom
 * (7:5 bertangga di desktop, 1 kolom bersih di 390px) + Lightbox tajam layar penuh.
 */
export function EditorialGallerySection({ photos }: EditorialGallerySectionProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    if (activeIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveIndex(null);
      } else if (event.key === "ArrowRight") {
        setActiveIndex((prev) =>
          prev === null ? null : (prev + 1) % photos.length
        );
      } else if (event.key === "ArrowLeft") {
        setActiveIndex((prev) =>
          prev === null ? null : (prev - 1 + photos.length) % photos.length
        );
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeIndex, photos.length]);

  if (photos.length === 0) return null;

  const activePhoto = activeIndex !== null ? photos[activeIndex] : null;

  return (
    <section
      aria-labelledby="editorial-gallery-heading"
      className="bg-canvas py-24 lg:py-36"
    >
      <div className="editorial-container space-y-12 lg:space-y-16">
        {/* Header Seksi: Col 1 Eyebrow + Col 5 Judul & Link */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-4 lg:gap-x-5 items-baseline">
          <div className="lg:col-span-4">
            <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-accent-gold">
              Dokumentasi Pementasan
            </p>
          </div>
          <div className="lg:col-span-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <h2
              id="editorial-gallery-heading"
              className="font-display font-medium text-[30px] lg:text-[40px] leading-[1.1] tracking-[-0.015em] text-text-primary max-w-lg"
            >
              Rekam jejak tubuh, cahaya, dan ruang panggung.
            </h2>
            <Link href="/karya" className="editorial-arrow-link shrink-0">
              <span>Buka Arsip Lengkap</span>
              <span aria-hidden="true" className="editorial-arrow-icon">
                →
              </span>
            </Link>
          </div>
        </div>

        {/* Grid Asimetris 12-Kolom (Jika tunggal: selaras poros Col 5–12; jika multi: 7+5 bertangga) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-12 lg:gap-x-5 lg:gap-y-20 items-start">
          {photos.slice(0, 4).map((photo, idx) => {
            const isSingle = photos.length === 1;
            const layoutClass = isSingle
              ? "lg:col-start-5 lg:col-span-8"
              : idx === 0
                ? "lg:col-span-7"
                : idx === 1
                  ? "lg:col-span-5 lg:mt-16"
                  : idx === 2
                    ? "lg:col-span-5"
                    : "lg:col-span-7 lg:mt-12";

            const aspectClass =
              isSingle || idx === 0 || idx === 3 ? "aspect-[16/10]" : "aspect-[4/5]";

            return (
              <figure key={`${photo.src}-${idx}`} className={`${layoutClass} group space-y-3`}>
                <button
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Perbesar dokumentasi: ${photo.caption}`}
                  className={`relative block w-full ${aspectClass} overflow-hidden bg-surface-alt border border-border-subtle`}
                >
                  <Image
                    src={photo.src}
                    alt={photo.alt}
                    fill
                    sizes={
                      idx === 0 || idx === 3
                        ? "(max-width: 1024px) 90vw, 48vw"
                        : "(max-width: 1024px) 90vw, 34vw"
                    }
                    className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                  />
                </button>
                <figcaption className="flex items-baseline justify-between gap-4 text-xs text-text-secondary">
                  <span>{photo.caption}</span>
                  <span className="numeric-tabular text-text-muted shrink-0">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>

      {/* Lightbox Layar Penuh */}
      {activePhoto !== null && activeIndex !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau foto dokumentasi pementasan"
          className="fixed inset-0 z-[3020] bg-canvas flex flex-col justify-between p-4 md:p-8"
          onClick={() => setActiveIndex(null)}
        >
          <div
            className="flex items-center justify-between gap-4 border-b border-border-subtle pb-4"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="numeric-tabular text-xs uppercase tracking-[0.14em] text-text-secondary">
              {String(activeIndex + 1).padStart(2, "0")} /{" "}
              {String(photos.length).padStart(2, "0")}
            </p>
            <button
              type="button"
              onClick={() => setActiveIndex(null)}
              className="min-h-[44px] px-4 border border-border-subtle text-xs font-medium uppercase tracking-[0.14em] text-text-primary hover:border-accent-red hover:bg-accent-red transition-colors duration-200"
            >
              Tutup
            </button>
          </div>

          <div
            className="relative flex-1 my-6 w-full max-w-5xl mx-auto min-h-[260px]"
            onClick={(event) => event.stopPropagation()}
          >
            <Image
              src={activePhoto.src}
              alt={activePhoto.alt}
              fill
              sizes="100vw"
              className="object-contain"
            />
          </div>

          <div
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-border-subtle pt-4"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="text-sm text-text-secondary">{activePhoto.caption}</p>

            {photos.length > 1 ? (
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex(
                      (activeIndex - 1 + photos.length) % photos.length
                    )
                  }
                  className="min-h-[44px] px-4 border border-border-subtle text-xs font-medium uppercase tracking-[0.12em] text-text-primary hover:border-accent-red hover:bg-accent-red transition-colors duration-200"
                >
                  ← Sebelumnya
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((activeIndex + 1) % photos.length)
                  }
                  className="min-h-[44px] px-4 border border-border-subtle text-xs font-medium uppercase tracking-[0.12em] text-text-primary hover:border-accent-red hover:bg-accent-red transition-colors duration-200"
                >
                  Berikutnya →
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
