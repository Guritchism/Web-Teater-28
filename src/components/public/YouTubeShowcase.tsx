"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { YouTubeFeedResult } from "@/lib/services/youtube";

interface YouTubeEmbedPlayerProps {
  videoId: string;
  title: string;
  thumbnailUrl?: string;
  durationLabel?: string | null;
}

function PlayIcon() {
  return (
    <svg
      width="14"
      height="16"
      viewBox="0 0 14 16"
      fill="currentColor"
      aria-hidden="true"
      className="translate-x-[1px] shrink-0"
    >
      <path d="M1.5 1.2L12.8 8L1.5 14.8V1.2Z" />
    </svg>
  );
}

function ExternalArrowIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M5.5 2.5H2.5V11.5H11.5V8.5M8 2.5H11.5V6M11.5 2.5L6.5 7.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="square"
      />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1.5"
        y="2.75"
        width="11"
        height="9.75"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <path
        d="M4.5 1.25V3.5M9.5 1.25V3.5M1.5 6H12.5"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="square"
      />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M1.5 8C3.1 4.9 5.3 3.5 8 3.5C10.7 3.5 12.9 4.9 14.5 8C12.9 11.1 10.7 12.5 8 12.5C5.3 12.5 3.1 11.1 1.5 8Z"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d={direction === "left" ? "M10 3.5L5.5 8L10 12.5" : "M6 3.5L10.5 8L6 12.5"}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
    </svg>
  );
}

function shortenPlaylistLabel(title: string): string {
  const cleaned = title
    .replace(/\s*UKM\s+TEATER\s+28\s*/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return title;
  return cleaned.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatFullDateId(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime()) || date.getFullYear() <= 1970) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatViewCountId(views: number | null | undefined): string | null {
  if (typeof views !== "number" || !Number.isFinite(views) || views < 0) {
    return null;
  }
  return `${new Intl.NumberFormat("id-ID").format(views)} tayangan`;
}

export function YouTubeEmbedPlayer({
  videoId,
  title,
  thumbnailUrl,
  durationLabel,
}: YouTubeEmbedPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [useFallbackThumb, setUseFallbackThumb] = useState(false);

  const resolvedThumb = thumbnailUrl
    ? thumbnailUrl
    : useFallbackThumb
      ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
      : `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;

  if (isPlaying) {
    return (
      <div className="relative w-full aspect-video bg-canvas overflow-hidden">
        <iframe
          src={`https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          className="absolute inset-0 w-full h-full border-0"
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setIsPlaying(true)}
      aria-label={`Putar video: ${title}`}
      className="group relative block w-full aspect-video bg-elevated overflow-hidden text-left"
    >
      <Image
        src={resolvedThumb}
        alt={title}
        fill
        sizes="(max-width: 640px) 84vw, (max-width: 1024px) 46vw, 32vw"
        onError={() => {
          if (!thumbnailUrl && !useFallbackThumb) {
            setUseFallbackThumb(true);
          }
        }}
        className="object-cover brightness-[0.86] transition-[filter,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:brightness-100 group-hover:scale-[1.04]"
      />

      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(to top, rgba(12,10,9,0.72) 0%, rgba(12,10,9,0.18) 45%, rgba(12,10,9,0.28) 100%)",
        }}
      />

      {/* Tombol Putar Bulat di Tengah Thumbnail */}
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center"
      >
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-text-primary/92 text-canvas transition-[transform,background-color,color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:bg-accent-red group-hover:text-text-primary">
          <PlayIcon />
        </span>
      </span>

      {/* Durasi di Pojok Kanan Bawah */}
      {durationLabel ? (
        <span className="pointer-events-none numeric-tabular absolute bottom-2.5 right-2.5 bg-canvas/90 px-2 py-0.5 text-[11px] font-medium text-text-primary">
          {durationLabel}
        </span>
      ) : null}
    </button>
  );
}

interface YouTubeShowcaseProps {
  feed: YouTubeFeedResult;
  compactHome?: boolean;
}

export function YouTubeShowcase({ feed }: YouTubeShowcaseProps) {
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>("all");
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const filteredVideos =
    feed.status === "ok"
      ? selectedPlaylistId === "all"
        ? feed.videos
        : feed.videos.filter((video) => video.playlistId === selectedPlaylistId)
      : [];

  const syncScrollControls = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollTo({ left: 0, behavior: "auto" });
    const raf = window.requestAnimationFrame(syncScrollControls);
    window.addEventListener("resize", syncScrollControls, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", syncScrollControls);
    };
  }, [selectedPlaylistId, filteredVideos.length, syncScrollControls]);

  const scrollTrackBy = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(280, Math.round(el.clientWidth * 0.85));
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  if (feed.status !== "ok" || feed.videos.length === 0) {
    return (
      <div className="border-t border-border-subtle pt-6 max-w-xl space-y-2">
        <p className="font-display text-2xl text-text-primary">
          Playlist video belum dapat dimuat
        </p>
        <p className="text-sm text-text-secondary leading-[1.65]">
          {feed.message ??
            "Daftar video dari playlist resmi YouTube belum tersedia saat ini."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Tab filter playlist */}
      {feed.playlists.length > 0 ? (
        <div
          role="tablist"
          aria-label="Filter playlist YouTube"
          className="flex flex-nowrap items-center gap-x-6 overflow-x-auto no-scrollbar border-b border-border-subtle -mx-5 px-5 sm:mx-0 sm:px-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedPlaylistId === "all"}
            onClick={() => setSelectedPlaylistId("all")}
            className={`shrink-0 whitespace-nowrap min-h-[44px] pb-3 text-xs font-medium uppercase tracking-[0.12em] border-b-2 transition-colors duration-200 -mb-[1px] ${
              selectedPlaylistId === "all"
                ? "border-accent-red text-text-primary"
                : "border-transparent text-text-secondary hover:text-text-primary"
            }`}
          >
            <span>Semua</span>
            <span className="numeric-tabular ml-1.5 text-[11px] text-text-muted">
              ({feed.videos.length})
            </span>
          </button>

          {feed.playlists.map((playlist) => {
            const isActive = selectedPlaylistId === playlist.id;
            return (
              <button
                key={playlist.id}
                type="button"
                role="tab"
                aria-label={`${playlist.title} (${playlist.videoCount} video)`}
                aria-selected={isActive}
                onClick={() => setSelectedPlaylistId(playlist.id)}
                className={`shrink-0 whitespace-nowrap min-h-[44px] pb-3 text-xs font-medium uppercase tracking-[0.12em] border-b-2 transition-colors duration-200 -mb-[1px] ${
                  isActive
                    ? "border-accent-red text-text-primary"
                    : "border-transparent text-text-secondary hover:text-text-primary"
                }`}
              >
                <span>{shortenPlaylistLabel(playlist.title)}</span>
                <span className="numeric-tabular ml-1.5 text-[11px] text-text-muted">
                  ({playlist.videoCount})
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Carousel Horizontal Kartu Video + Tombol Panah Kiri / Kanan */}
      <div className="relative">
        <div
          ref={trackRef}
          onScroll={syncScrollControls}
          className="flex items-stretch gap-4 sm:gap-5 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-pl-5 sm:scroll-pl-0 -mx-5 px-5 sm:mx-0 sm:px-0 pb-1"
        >
          {filteredVideos.map((video) => {
            const dateLabel = formatFullDateId(video.publishedAt);
            const viewsLabel = formatViewCountId(video.viewCount);

            return (
              <article
                key={`${video.playlistId}-${video.id}`}
                className="snap-start shrink-0 w-[84vw] max-w-[340px] sm:w-[320px] lg:w-[calc((100%-2.5rem)/3)] lg:max-w-none flex flex-col bg-canvas border border-border-subtle overflow-hidden"
              >
                <YouTubeEmbedPlayer
                  videoId={video.id}
                  title={video.title}
                  thumbnailUrl={video.thumbnailUrl}
                  durationLabel={video.durationLabel}
                />

                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary numeric-tabular">
                      {dateLabel ? (
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarIcon />
                          <span>{dateLabel}</span>
                        </span>
                      ) : null}
                      {viewsLabel ? (
                        <span className="inline-flex items-center gap-1.5">
                          <EyeIcon />
                          <span>{viewsLabel}</span>
                        </span>
                      ) : null}
                    </div>

                    <h3 className="font-display font-medium text-lg sm:text-[19px] leading-[1.28] text-text-primary line-clamp-2">
                      {video.title}
                    </h3>
                  </div>

                  <a
                    href={video.watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-auto inline-flex items-center justify-center gap-2 w-full min-h-[42px] px-4 border border-border-subtle text-xs font-medium uppercase tracking-[0.1em] text-text-primary hover:border-accent-red hover:bg-accent-red transition-colors duration-200"
                  >
                    <span>Tonton di YouTube</span>
                    <ExternalArrowIcon />
                  </a>
                </div>
              </article>
            );
          })}
        </div>

        {/* Tombol Panah Geser Kiri (Desktop/Tablet) */}
        {canScrollLeft ? (
          <button
            type="button"
            onClick={() => scrollTrackBy(-1)}
            aria-label="Geser playlist ke kiri"
            className="hidden sm:inline-flex items-center justify-center size-10 rounded-full bg-elevated/95 border border-border-subtle text-text-primary hover:border-accent-red hover:bg-accent-red transition-colors duration-200 absolute -left-5 top-1/2 -translate-y-1/2 z-10"
          >
            <ChevronIcon direction="left" />
          </button>
        ) : null}

        {/* Tombol Panah Geser Kanan (Desktop/Tablet) */}
        {canScrollRight ? (
          <button
            type="button"
            onClick={() => scrollTrackBy(1)}
            aria-label="Geser playlist ke kanan"
            className="hidden sm:inline-flex items-center justify-center size-10 rounded-full bg-elevated/95 border border-border-subtle text-text-primary hover:border-accent-red hover:bg-accent-red transition-colors duration-200 absolute -right-5 top-1/2 -translate-y-1/2 z-10"
          >
            <ChevronIcon direction="right" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
