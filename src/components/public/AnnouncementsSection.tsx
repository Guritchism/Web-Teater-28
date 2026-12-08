"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import type { Announcement } from "@/types/database";

interface AnnouncementsSectionProps {
  announcements: Announcement[];
  embedded?: boolean;
}

function formatDateId(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function AnnouncementsSection({
  announcements,
  embedded = false,
}: AnnouncementsSectionProps) {
  const [selected, setSelected] = useState<Announcement | null>(null);

  useEffect(() => {
    if (!selected) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelected(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selected]);

  // Otomatis tersembunyi jika tidak ada pengumuman aktif
  if (announcements.length === 0) {
    return null;
  }

  const content = (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-8 lg:gap-x-5 items-start">
      {/* Kolom 1–4: Eyebrow & pengantar ringkas */}
      <div className="lg:col-span-4 space-y-2.5 lg:pr-6">
        <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-accent-gold">
          Pengumuman Ringkas
        </p>
        <h3
          id="announcements-heading"
          className="font-display font-medium text-[26px] lg:text-[32px] leading-[1.12] tracking-[-0.01em] text-text-primary"
        >
          Kabar &amp; Warta Panggung
        </h3>
        <p className="text-sm leading-[1.6] text-text-secondary">
          Informasi resmi jadwal latihan terbuka, rekrutmen, dan agenda terkini UKM Teater 28.
        </p>
      </div>

      {/* Kolom 5–12: Daftar baris terbuka bergaris 1px #302A25 */}
      <div className="lg:col-span-8">
        <ul className="divide-y divide-border-subtle border-y border-border-subtle">
          {announcements.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setSelected(item)}
                className="w-full text-left py-6 px-3 -mx-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 hover:bg-elevated transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group"
              >
                <div className="space-y-2 max-w-xl">
                  <p className="numeric-tabular text-xs uppercase tracking-[0.12em] text-text-secondary">
                    {formatDateId(item.published_at)}
                  </p>
                  <h4 className="font-display font-medium text-xl lg:text-2xl leading-[1.2] text-text-primary group-hover:text-accent-red transition-colors duration-200">
                    {item.title}
                  </h4>
                  <p className="text-sm text-text-secondary leading-[1.6]">
                    {item.summary}
                  </p>
                </div>

                <span className="shrink-0 inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.14em] text-text-primary group-hover:text-accent-red transition-colors duration-200">
                  <span>Baca</span>
                  <span
                    aria-hidden="true"
                    className="inline-block transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1.5"
                  >
                    →
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );

  return (
    <>
      {embedded ? (
        <div
          aria-labelledby="announcements-heading"
          className="mt-20 pt-14 border-t border-border-subtle"
        >
          {content}
        </div>
      ) : (
        <section
          aria-labelledby="announcements-heading"
          className="bg-surface-alt py-20 lg:py-28 border-t border-border-subtle"
        >
          <div className="editorial-container">{content}</div>
        </section>
      )}

      {/* Modal / Laci Baca Detail Pengumuman (#201C19 Charcoal Warm) */}
      {selected ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="announcement-modal-title"
          className="fixed inset-0 z-[3020] flex items-center justify-center p-4 md:p-8 bg-canvas/90"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-elevated border border-border-subtle p-6 md:p-10 space-y-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-6 border-b border-border-subtle pb-5">
              <div className="space-y-2">
                <p className="numeric-tabular text-xs uppercase tracking-[0.14em] text-accent-gold">
                  {formatDateId(selected.published_at)}
                </p>
                <h3
                  id="announcement-modal-title"
                  className="font-display font-medium text-2xl md:text-3xl leading-[1.15] text-text-primary"
                >
                  {selected.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setSelected(null)}
                className="shrink-0 min-h-[44px] px-4 border border-border-subtle text-xs font-medium uppercase tracking-[0.14em] text-text-secondary hover:text-text-primary hover:border-accent-red hover:bg-accent-red transition-colors duration-200"
              >
                Tutup
              </button>
            </div>

            {selected.image_url ? (
              <div className="relative w-full aspect-[16/9] bg-canvas overflow-hidden border border-border-subtle">
                <Image
                  src={selected.image_url}
                  alt={selected.title}
                  fill
                  sizes="(max-width: 768px) 92vw, 640px"
                  className="object-cover"
                />
              </div>
            ) : null}

            <div className="text-[15px] md:text-base leading-[1.7] text-text-primary whitespace-pre-line">
              {selected.body}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
