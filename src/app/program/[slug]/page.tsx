import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getProgramBySlug,
  ORGANIZATION_IDENTITY,
  PROGRAMS,
} from "@/data/organization";
import { getProductions } from "@/lib/queries/public";
import { PublicShell } from "@/components/layout/PublicShell";
import {
  DocumentationGallery,
  type GalleryImageItem,
} from "@/components/public/DocumentationGallery";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const program = getProgramBySlug(slug);
  if (!program) {
    return {
      title: "Program Kerja",
      description:
        "Program kerja dan dokumentasi pementasan UKM Teater 28 Universitas Siliwangi.",
    };
  }

  return {
    title: program.title,
    description: program.summary,
    openGraph: {
      title: `${program.title} · UKM Teater 28`,
      description: program.summary,
      images: program.coverImage
        ? [{ url: program.coverImage, alt: `Dokumentasi ${program.title}` }]
        : undefined,
    },
  };
}

export function generateStaticParams() {
  return PROGRAMS.map((program) => ({ slug: program.slug }));
}

function ArrowRightIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M2.5 7H11.5M11.5 7L7.5 3M11.5 7L7.5 11"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="square"
      />
    </svg>
  );
}

async function ProgramDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  const { slug } = await params;
  const program = getProgramBySlug(slug);

  if (!program) {
    notFound();
  }

  const relatedProductions = await getProductions({ category: program.category });

  const galleryMap = new Map<string, GalleryImageItem>();

  for (let i = 0; i < program.galleryImages.length; i++) {
    const src = program.galleryImages[i];
    if (!galleryMap.has(src)) {
      galleryMap.set(src, {
        src,
        alt: `Dokumentasi ${program.title} #${i + 1}`,
        caption: `${program.shortTitle} · Dokumentasi ${i + 1}`,
      });
    }
  }

  // Hanya masukkan foto dokumentasi panggung landscape ke galeri 16:10
  // (poster potret ditampilkan utuh di halaman /karya agar tidak terpotong).
  for (const prod of relatedProductions) {
    const imgs = prod.documentation_images.filter(Boolean);
    const hasYearInTitle = prod.title.includes(String(prod.year));
    const captionLabel = hasYearInTitle
      ? prod.title
      : `${prod.title} · ${prod.year}`;
    for (const src of imgs) {
      if (!galleryMap.has(src)) {
        galleryMap.set(src, {
          src,
          alt: hasYearInTitle
            ? `Dokumentasi ${prod.title}`
            : `Dokumentasi ${prod.title} (${prod.year})`,
          caption: captionLabel,
        });
      }
    }
  }

  const galleryItems = Array.from(galleryMap.values());
  const heroCoverImage =
    program.coverImage ||
    galleryItems[0]?.src ||
    ORGANIZATION_IDENTITY.heroImagePath;

  const currentIdx = PROGRAMS.findIndex((p) => p.slug === program.slug);
  const nextProgram = PROGRAMS[(currentIdx + 1) % PROGRAMS.length];

  return (
    <>
      {/* 1. HEADER & DESKRIPSI PROGRAM */}
      <section className="bg-canvas pt-24 pb-14 sm:pt-28 sm:pb-16 lg:pt-36 lg:pb-24">
        <div className="editorial-container space-y-8 lg:space-y-10">
          <div className="flex items-center justify-between gap-4 border-b border-border-subtle pb-4">
            <Link
              href="/program"
              className="min-h-[44px] inline-flex items-center text-sm font-medium text-text-secondary hover:text-text-primary transition-colors duration-200"
            >
              ← Semua program
            </Link>
            <span className="numeric-tabular text-xs font-medium uppercase tracking-[0.14em] text-accent-gold">
              {program.orderLabel} / 04
            </span>
          </div>

          <div className="space-y-3 max-w-3xl">
            <h1 className="font-display font-medium text-[36px] sm:text-[50px] lg:text-[64px] leading-[1.02] tracking-[-0.025em] text-text-primary text-balance">
              {program.title}
            </h1>
            <p className="font-display italic text-lg sm:text-xl lg:text-2xl text-text-secondary leading-[1.35]">
              {program.tagline}
            </p>
          </div>

          <div className="relative w-full aspect-[16/10] lg:aspect-[21/9] bg-surface-alt overflow-hidden border border-border-subtle">
            <Image
              src={heroCoverImage}
              alt={`Dokumentasi utama ${program.title}`}
              fill
              priority
              sizes="(max-width: 1024px) 94vw, 84vw"
              className="object-cover object-center"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-8 lg:gap-x-10 pt-2">
            <div className="lg:col-span-7 space-y-4 text-[15px] sm:text-base leading-[1.72] text-text-secondary">
              {program.description.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>

            <ul className="lg:col-span-5 border-y border-border-subtle divide-y divide-border-subtle self-start">
              {program.highlights.map((item, idx) => (
                <li
                  key={idx}
                  className="py-3.5 flex items-baseline gap-4 text-sm text-text-primary/90 leading-[1.55]"
                >
                  <span className="numeric-tabular text-xs font-medium text-accent-gold shrink-0">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 2. GALERI DOKUMENTASI */}
      <section className="bg-surface-alt py-16 sm:py-20 lg:py-24 border-t border-border-subtle">
        <div className="editorial-container space-y-8 lg:space-y-10">
          <h2 className="font-display font-medium text-[28px] sm:text-[34px] lg:text-[40px] leading-[1.1] tracking-[-0.015em] text-text-primary">
            Galeri {program.shortTitle}
          </h2>

          <DocumentationGallery images={galleryItems} columns={3} />
        </div>
      </section>

      {/* 3. RIWAYAT PEMENTASAN TERKAIT */}
      <section className="bg-canvas py-16 sm:py-20 lg:py-24 border-t border-border-subtle">
        <div className="editorial-container space-y-8 lg:space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <h2 className="font-display font-medium text-[28px] sm:text-[34px] lg:text-[40px] leading-[1.1] tracking-[-0.015em] text-text-primary">
              Riwayat Pementasan {program.shortTitle}
            </h2>
            <Link href="/karya" className="editorial-arrow-link shrink-0 self-start sm:self-end">
              <span>Semua Karya</span>
              <span className="editorial-arrow-icon">
                <ArrowRightIcon />
              </span>
            </Link>
          </div>

          {relatedProductions.length === 0 ? (
            <p className="border-t border-border-subtle pt-5 text-sm text-text-secondary max-w-xl leading-[1.65]">
              Dokumentasi program ini ditampilkan melalui galeri foto di atas.
            </p>
          ) : (
            <ul className="divide-y divide-border-subtle border-y border-border-subtle">
              {relatedProductions.map((prod) => (
                <li key={prod.id}>
                  <Link
                    href={`/karya/${prod.slug}`}
                    className="py-5 px-2 -mx-2 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 sm:gap-6 hover:bg-surface-alt transition-colors duration-200 group"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-6 min-w-0">
                      <span className="numeric-tabular text-xs font-medium text-accent-gold shrink-0">
                        {prod.year}
                      </span>
                      <h3 className="font-display font-medium text-xl sm:text-2xl leading-[1.2] text-text-primary group-hover:text-accent-red transition-colors duration-200 truncate">
                        {prod.title}
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.12em] text-text-secondary group-hover:text-accent-red shrink-0">
                      <span>Detail</span>
                      <ArrowRightIcon />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {/* Navigasi Program Berikutnya */}
          <div className="pt-8 border-t border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs uppercase tracking-[0.14em] text-text-muted">
              Program Berikutnya
            </span>
            <Link
              href={`/program/${nextProgram.slug}`}
              className="group inline-flex items-center gap-3 min-h-[44px]"
            >
              <span className="font-display font-medium text-2xl lg:text-3xl leading-[1.15] text-text-primary group-hover:text-accent-red transition-colors duration-200">
                {nextProgram.title}
              </span>
              <span className="text-text-primary group-hover:text-accent-red transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1">
                <ArrowRightIcon />
              </span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

export default function ProgramDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <PublicShell>
      <Suspense
        fallback={
          <section className="bg-canvas pt-28 pb-20">
            <div className="editorial-container text-sm text-text-secondary">
              Memuat detail program kerja...
            </div>
          </section>
        }
      >
        <ProgramDetailContent params={params} />
      </Suspense>
    </PublicShell>
  );
}
