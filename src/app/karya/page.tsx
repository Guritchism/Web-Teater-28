import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { getProductions } from "@/lib/queries/public";
import { getYouTubePlaylistVideos } from "@/lib/services/youtube";
import { PublicShell } from "@/components/layout/PublicShell";
import { ProductionsArchive } from "@/components/public/ProductionsArchive";
import { YouTubeShowcase } from "@/components/public/YouTubeShowcase";

export const metadata: Metadata = {
  title: "Karya & Dokumentasi Pementasan",
  description:
    "Arsip dokumentasi pementasan UKM Teater 28 Universitas Siliwangi serta etalase playlist video resmi dari kanal YouTube UKM Teater 28.",
};

async function KaryaDynamicContent() {
  await connection();
  const [productions, youtubeFeed] = await Promise.all([
    getProductions({ limit: 50 }),
    getYouTubePlaylistVideos(),
  ]);

  return (
    <>
      {/* 1. ARSIP PEMENTASAN */}
      <section
        id="dokumentasi"
        className="scroll-mt-20 bg-surface-alt py-14 sm:py-20 lg:py-24 border-t border-border-subtle"
      >
        <div className="editorial-container space-y-8 lg:space-y-12">
          <h2 className="font-display font-medium text-[28px] sm:text-[36px] lg:text-[42px] leading-[1.1] tracking-[-0.015em] text-text-primary">
            Arsip Pementasan (2011–2025)
          </h2>

          <ProductionsArchive productions={productions} />
        </div>
      </section>

      {/* 2. PLAYLIST VIDEO YOUTUBE */}
      <section
        id="video"
        className="scroll-mt-20 bg-canvas py-14 sm:py-20 lg:py-24 border-t border-border-subtle"
      >
        <div className="editorial-container space-y-8 lg:space-y-12">
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-display font-medium text-[28px] sm:text-[36px] lg:text-[42px] leading-[1.1] tracking-[-0.015em] text-text-primary">
              Playlist Video Resmi
            </h2>
            <p className="text-sm sm:text-[15px] text-text-secondary leading-[1.65]">
              Rekaman Pentas Keliling, Monolog, dan Ujian Resital langsung dari
              kanal YouTube UKM Teater 28.
            </p>
          </div>

          <YouTubeShowcase feed={youtubeFeed} />
        </div>
      </section>
    </>
  );
}

export default function KaryaPage() {
  return (
    <PublicShell>
      <section className="bg-canvas pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-36 lg:pb-20">
        <div className="editorial-container space-y-6">
          <div className="space-y-3 max-w-3xl">
            <h1 className="font-display font-medium text-[38px] sm:text-[52px] lg:text-[66px] leading-[1.02] tracking-[-0.025em] text-text-primary text-balance">
              Karya &amp; Dokumentasi
            </h1>
            <p className="text-[15px] sm:text-base lg:text-[17px] leading-[1.68] text-text-secondary max-w-[58ch]">
              Arsip poster, dokumentasi panggung, dan rekaman video pementasan
              UKM Teater 28 Universitas Siliwangi lintas angkatan.
            </p>
          </div>

          <nav
            aria-label="Navigasi bagian halaman Karya"
            className="flex flex-nowrap items-center gap-x-6 overflow-x-auto no-scrollbar border-y border-border-subtle py-1 -mx-5 px-5 sm:mx-0 sm:px-0"
          >
            <a
              href="#dokumentasi"
              className="shrink-0 whitespace-nowrap inline-flex items-center min-h-[44px] text-xs font-medium uppercase tracking-[0.14em] text-text-secondary hover:text-text-primary transition-colors duration-200"
            >
              Arsip Pementasan
            </a>
            <a
              href="#video"
              className="shrink-0 whitespace-nowrap inline-flex items-center min-h-[44px] text-xs font-medium uppercase tracking-[0.14em] text-text-secondary hover:text-text-primary transition-colors duration-200"
            >
              Playlist YouTube
            </a>
          </nav>
        </div>
      </section>

      <Suspense
        fallback={
          <section className="bg-surface-alt py-20 border-t border-border-subtle">
            <div className="editorial-container text-sm text-text-secondary">
              Memuat arsip dokumentasi dan playlist YouTube...
            </div>
          </section>
        }
      >
        <KaryaDynamicContent />
      </Suspense>
    </PublicShell>
  );
}
