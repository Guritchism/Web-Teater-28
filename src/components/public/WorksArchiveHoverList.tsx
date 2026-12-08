"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";

export interface HoverPreviewWorkItem {
  id: string;
  slug: string;
  title: string;
  categoryLabel: string;
  year: number;
  imageSrc: string;
}

interface WorksArchiveHoverListProps {
  items: HoverPreviewWorkItem[];
}

/**
 * Daftar indeks ringkas karya pementasan dengan Desktop Hover Image Preview.
 * - Khusus pointer presisi (>=1024px, hover: hover & pointer: fine).
 * - Interpolasi posisi via `transform: translate3d()` dengan rAF yang berhenti otomatis saat diam/keluar.
 * - Tidak merender pratinjau mengambang di layar sentuh / mobile 390px.
 */
export function WorksArchiveHoverList({ items }: WorksArchiveHoverListProps) {
  const [activeItem, setActiveItem] = useState<HoverPreviewWorkItem | null>(null);
  const [canHoverPreview, setCanHoverPreview] = useState(false);

  const previewRef = useRef<HTMLDivElement | null>(null);
  const targetPosRef = useRef({ x: 0, y: 0 });
  const currentPosRef = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia(
      "(min-width: 1024px) and (hover: hover) and (pointer: fine)"
    );
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setCanHoverPreview(mq.matches && !reduced.matches);
    sync();
    mq.addEventListener("change", sync);
    reduced.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
      reduced.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const stepAnimation = () => {
    const el = previewRef.current;
    if (!el) {
      rafRef.current = null;
      return;
    }

    const dx = targetPosRef.current.x - currentPosRef.current.x;
    const dy = targetPosRef.current.y - currentPosRef.current.y;

    currentPosRef.current.x += dx * 0.16;
    currentPosRef.current.y += dy * 0.16;

    el.style.transform = `translate3d(${currentPosRef.current.x}px, ${currentPosRef.current.y}px, 0)`;

    if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) {
      rafRef.current = null;
      return;
    }

    rafRef.current = window.requestAnimationFrame(stepAnimation);
  };

  const handlePointerMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!canHoverPreview) return;
    const nextX = Math.min(window.innerWidth - 296, event.clientX + 24);
    const nextY = Math.max(84, Math.min(window.innerHeight - 220, event.clientY - 96));

    if (!activeItem) {
      currentPosRef.current = { x: nextX, y: nextY };
    }
    targetPosRef.current = { x: nextX, y: nextY };

    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(stepAnimation);
    }
  };

  if (items.length === 0) return null;

  return (
    <div
      onMouseMove={handlePointerMove}
      onMouseLeave={() => setActiveItem(null)}
      className="mt-16 pt-12 border-t border-border-subtle"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-6 lg:gap-x-5 items-start">
        <div className="lg:col-span-4 space-y-2">
          <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-accent-gold">
            Indeks Arsip
          </p>
          <p className="text-sm text-text-secondary max-w-xs leading-[1.6]">
            Sorot judul pementasan untuk pratinjau cepat dokumentasi panggung.
          </p>
        </div>

        <ul className="lg:col-span-8 divide-y divide-border-subtle border-y border-border-subtle">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={`/karya/${item.slug}`}
                onMouseEnter={(e) => {
                  if (canHoverPreview) {
                    const x = Math.min(window.innerWidth - 296, e.clientX + 24);
                    const y = Math.max(84, Math.min(window.innerHeight - 220, e.clientY - 96));
                    if (!activeItem) {
                      currentPosRef.current = { x, y };
                      if (previewRef.current) {
                        previewRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
                      }
                    }
                    targetPosRef.current = { x, y };
                  }
                  setActiveItem(item);
                }}
                onFocus={() => setActiveItem(item)}
                className="group py-4 flex items-baseline justify-between gap-4 transition-colors duration-200"
              >
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span className="numeric-tabular text-xs font-medium text-text-secondary">
                    {item.year}
                  </span>
                  <span className="font-display font-medium text-xl lg:text-2xl text-text-primary group-hover:text-accent-red transition-colors duration-200">
                    {item.title}
                  </span>
                </div>
                <span className="shrink-0 text-xs uppercase tracking-[0.12em] text-text-secondary group-hover:text-text-primary">
                  {item.categoryLabel}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      {/* Pratinjau Gambar Mengambang Khusus Desktop Pointer Presisi (0px tajam, tanpa shadow) */}
      {canHoverPreview ? (
        <div
          ref={previewRef}
          aria-hidden="true"
          className={`fixed top-0 left-0 z-30 pointer-events-none w-[268px] border border-border-subtle bg-canvas transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            activeItem ? "opacity-100" : "opacity-0"
          }`}
        >
          {activeItem ? (
            <>
              <div className="relative w-full aspect-[4/3] overflow-hidden bg-surface-alt">
                <Image
                  src={activeItem.imageSrc}
                  alt={activeItem.title}
                  fill
                  sizes="268px"
                  className="object-cover"
                />
              </div>
              <div className="px-3 py-2 flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.1em] text-text-secondary bg-canvas">
                <span className="truncate text-text-primary">{activeItem.title}</span>
                <span className="numeric-tabular text-accent-gold shrink-0">
                  {activeItem.year}
                </span>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
