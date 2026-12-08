import { Suspense } from "react";
import { connection } from "next/server";
import Image from "next/image";
import Link from "next/link";
import {
  ORGANIZATION_IDENTITY,
  ORGANIZATION_INTRO,
  PROGRAMS,
  STANISLAVSKI_QUOTE,
  TEAM_DIMENSIONS,
} from "@/data/organization";
import {
  getActiveTicketingEvent,
  getProductions,
} from "@/lib/queries/public";
import { getYouTubePlaylistVideos } from "@/lib/services/youtube";
import { PublicShell } from "@/components/layout/PublicShell";
import { HomeHero } from "@/components/public/HomeHero";
import {
  ProgramPillarsSection,
  type ProgramPillarItem,
} from "@/components/public/ProgramPillarsSection";
import { YouTubeShowcase } from "@/components/public/YouTubeShowcase";

function formatSessionShortWib(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function HomeFallbackSkeleton() {
  return (
    <section className="relative min-h-[100dvh] w-full overflow-hidden bg-canvas flex flex-col justify-end">
      <div className="absolute inset-0">
        <video
          src={ORGANIZATION_IDENTITY.heroVideoPath}
          poster={ORGANIZATION_IDENTITY.heroImagePath}
          width={1920}
          height={1080}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          className="h-full w-full object-cover object-center"
        />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            "linear-gradient(to top, #0C0A09 0%, rgba(12, 10, 9, 0.86) 28%, rgba(12, 10, 9, 0.36) 58%, rgba(12, 10, 9, 0.42) 100%)",
        }}
      />
      <div className="relative z-20 editorial-container pt-28 pb-12 space-y-5">
        <h1 className="font-display font-medium text-[38px] sm:text-[54px] lg:text-[72px] leading-[1.0] tracking-[-0.025em] text-text-primary">
          {ORGANIZATION_IDENTITY.slogan}
        </h1>
        <p className="text-[15px] sm:text-base lg:text-lg leading-[1.6] text-text-primary/85 max-w-[48ch]">
          UKM Teater 28 Universitas Siliwangi. {ORGANIZATION_IDENTITY.tagline}.
        </p>
      </div>
    </section>
  );
}

async function HomeDynamicContent() {
  await connection();

  const [activeEvent, productions, youtubeFeed] = await Promise.all([
    getActiveTicketingEvent(),
    getProductions({ limit: 50 }),
    getYouTubePlaylistVideos(),
  ]);

  const heroVideoSrc = ORGANIZATION_IDENTITY.heroVideoPath;

  const heroPosterSrc =
    ORGANIZATION_IDENTITY.heroImagePath;

  const heroReelImages = [
    ORGANIZATION_IDENTITY.heroImagePath,
    ...PROGRAMS.map((p) => p.coverImage),
  ].slice(0, 4);

  const programPillars: ProgramPillarItem[] = PROGRAMS.map((program) => {
    const archiveCount = productions.filter(
      (prod) => prod.program_category === program.category
    ).length;

    return {
      slug: program.slug,
      orderLabel: program.orderLabel,
      title: program.title,
      summary: program.summary,
      imageSrc: program.coverImage,
      imageAlt: `Dokumentasi program ${program.title} UKM Teater 28`,
      archiveCount: archiveCount > 0 ? archiveCount : undefined,
    };
  });

  const creativeDimensions = TEAM_DIMENSIONS.filter((dim) => dim.key !== "inti");

  return (
    <>
      <HomeHero
        videoSrc={heroVideoSrc}
        posterSrc={heroPosterSrc}
        posterAlt="Dokumentasi pementasan UKM Teater 28 Universitas Siliwangi"
        reelImages={heroReelImages}
        activeEvent={
          activeEvent
            ? {
              title: activeEvent.title,
              slug: activeEvent.slug,
              venue: activeEvent.venue,
              nextSessionLabel: formatSessionShortWib(
                activeEvent.next_session_datetime
              ),
              totalRemainingQuota: activeEvent.total_remaining_quota,
            }
            : null
        }
        slogan={ORGANIZATION_IDENTITY.slogan}
        tagline={ORGANIZATION_IDENTITY.tagline}
      />

      <section
        id="pengenalan"
        aria-labelledby="pengenalan-heading"
        className="scroll-mt-20 relative z-20 -mt-1 pt-20 pb-20 sm:pt-24 sm:pb-24 lg:pt-32 lg:pb-32"
        style={{
          background:
            "linear-gradient(to bottom, #0C0A09 0%, #0C0A09 10%, #100E0C 34%, #151210 62%, #151210 100%)",
        }}
      >
        <div className="editorial-container space-y-12 lg:space-y-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-8 lg:gap-x-12 items-start">
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-2">
                <p className="numeric-tabular text-xs font-medium text-accent-gold">
                  Berdiri 28 Oktober 1990
                </p>
                <h2
                  id="pengenalan-heading"
                  className="font-display font-medium text-[32px] sm:text-[42px] lg:text-[50px] leading-[1.04] tracking-[-0.02em] text-text-primary text-balance"
                >
                  Tentang UKM Teater 28
                </h2>
              </div>

              <div className="relative w-full aspect-[4/3] overflow-hidden bg-canvas border border-border-subtle">
                <Image
                  src="/images/tentang-beranda.jpg"
                  alt="Dokumentasi panggung UKM Teater 28 Universitas Siliwangi"
                  fill
                  sizes="(max-width: 1024px) 94vw, 36vw"
                  className="object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-7 lg:pt-8 space-y-7">
              <div className="space-y-4 text-[15px] sm:text-base leading-[1.74] text-text-secondary max-w-[60ch]">
                {ORGANIZATION_INTRO.paragraphs.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>

              <blockquote className="border-t border-border-subtle pt-5 max-w-[54ch] space-y-1.5">
                <p className="font-display italic text-xl sm:text-2xl leading-[1.35] text-text-primary">
                  “{STANISLAVSKI_QUOTE.text}”
                </p>
                <footer className="text-xs text-text-muted">
                  {STANISLAVSKI_QUOTE.author} · {STANISLAVSKI_QUOTE.translation}
                </footer>
              </blockquote>

              <div className="pt-4 border-t border-border-subtle flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-text-muted">
                  <span className="font-medium text-accent-gold">Empat dimensi</span>
                  {creativeDimensions.map((dim) => (
                    <span key={dim.key} className="text-text-secondary">
                      {dim.shortLabel}
                    </span>
                  ))}
                </div>

                <Link href="/tentang" className="editorial-arrow-link">
                  Sejarah 1990 &amp; kepengurusan
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <ProgramPillarsSection pillars={programPillars} />

      <section
        id="playlist"
        aria-labelledby="playlist-heading"
        className="scroll-mt-20 bg-surface-alt border-t border-border-subtle py-16 sm:py-24 lg:py-32"
      >
        <div className="editorial-container space-y-8 lg:space-y-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border-subtle pb-6">
            <div className="space-y-2">
              <h2
                id="playlist-heading"
                className="font-display font-medium text-[32px] sm:text-[40px] lg:text-[48px] leading-[1.06] tracking-[-0.02em] text-text-primary"
              >
                Rekaman pementasan
              </h2>
              <p className="text-sm sm:text-[15px] text-text-secondary max-w-[54ch] leading-[1.6]">
                Pentas Keliling, Monolog, dan Ujian Resital langsung dari kanal
                YouTube UKM Teater 28.
              </p>
            </div>

            <Link
              href="/karya"
              className="editorial-arrow-link shrink-0 self-start sm:self-end"
            >
              Arsip {productions.length} poster &amp; karya
            </Link>
          </div>

          <YouTubeShowcase feed={youtubeFeed} compactHome />
        </div>
      </section>
    </>
  );
}

export default function HomePage() {
  return (
    <PublicShell>
      <Suspense fallback={<HomeFallbackSkeleton />}>
        <HomeDynamicContent />
      </Suspense>
    </PublicShell>
  );
}
