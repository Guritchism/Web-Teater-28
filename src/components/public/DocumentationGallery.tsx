"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

export interface GalleryImageItem {
  src: string;
  alt: string;
  caption?: string;
}

interface DocumentationGalleryProps {
  images: GalleryImageItem[];
  columns?: 2 | 3;
}

export function DocumentationGallery({
  images,
  columns = 2,
}: DocumentationGalleryProps) {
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
          prev === null ? null : (prev + 1) % images.length
        );
      } else if (event.key === "ArrowLeft") {
        setActiveIndex((prev) =>
          prev === null ? null : (prev - 1 + images.length) % images.length
        );
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeIndex, images.length]);

  if (images.length === 0) {
    return null;
  }

  const gridColsClass =
    images.length === 1
      ? "grid-cols-1 max-w-3xl"
      : columns === 3
        ? "grid-cols-2 lg:grid-cols-3"
        : "grid-cols-2";

  const activeImage = activeIndex !== null ? images[activeIndex] : null;

  return (
    <>
      <div className={`grid ${gridColsClass} gap-3 sm:gap-5`}>
        {images.map((item, idx) => (
          <figure key={`${item.src}-${idx}`} className="group space-y-2">
            <button
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Perbesar foto dokumentasi: ${item.alt}`}
              className="relative block w-full aspect-[4/3] bg-elevated overflow-hidden border border-border-subtle focus-visible:outline-1 focus-visible:outline-border-strong"
            >
              <Image
                src={item.src}
                alt={item.alt}
                fill
                sizes={
                  images.length === 1
                    ? "(max-width: 1024px) 94vw, 60vw"
                    : columns === 3
                      ? "(max-width: 1024px) 46vw, 28vw"
                      : "(max-width: 1024px) 46vw, 42vw"
                }
                className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
              />
            </button>
            {item.caption ? (
              <figcaption className="text-[11px] sm:text-xs text-text-secondary truncate">
                {item.caption}
              </figcaption>
            ) : null}
          </figure>
        ))}
      </div>

      {activeImage !== null && activeIndex !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau dokumentasi pementasan"
          className="fixed inset-0 z-[3020] bg-canvas/96 flex flex-col justify-between p-4 md:p-8"
          onClick={() => setActiveIndex(null)}
        >
          <div
            className="flex items-center justify-between gap-4 border-b border-border-subtle pb-4"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="numeric-tabular text-xs text-text-secondary">
              {String(activeIndex + 1).padStart(2, "0")} /{" "}
              {String(images.length).padStart(2, "0")}
            </p>
            <button
              type="button"
              onClick={() => setActiveIndex(null)}
              className="min-h-[44px] px-4 border border-border-control text-sm font-medium text-text-primary hover:border-accent-red hover:bg-accent-red transition-colors duration-200"
            >
              Tutup
            </button>
          </div>

          <div
            className="relative flex-1 my-4 w-full max-w-5xl mx-auto min-h-[240px]"
            onClick={(event) => event.stopPropagation()}
          >
            <Image
              src={activeImage.src}
              alt={activeImage.alt}
              fill
              sizes="100vw"
              className="object-contain"
            />
          </div>

          <div
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-border-subtle pt-4 pb-[env(safe-area-inset-bottom)]"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="text-sm text-text-secondary">
              {activeImage.caption ?? activeImage.alt}
            </p>

            {images.length > 1 ? (
              <div className="grid grid-cols-2 sm:flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((activeIndex - 1 + images.length) % images.length)
                  }
                  className="min-h-[44px] px-4 border border-border-subtle text-xs font-medium uppercase tracking-[0.12em] text-text-primary hover:border-accent-red hover:bg-accent-red transition-colors duration-200"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIndex((activeIndex + 1) % images.length)}
                  className="min-h-[44px] px-4 border border-border-subtle text-xs font-medium uppercase tracking-[0.12em] text-text-primary hover:border-accent-red hover:bg-accent-red transition-colors duration-200"
                >
                  Berikutnya
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
