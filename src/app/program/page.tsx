import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import Image from "next/image";
import Link from "next/link";
import { ORGANIZATION_IDENTITY, PROGRAMS } from "@/data/organization";
import { getProductions } from "@/lib/queries/public";
import { PublicShell } from "@/components/layout/PublicShell";

export const metadata: Metadata = {
  title: "Program Kerja",
  description:
    "Empat program kerja utama UKM Teater 28 Universitas Siliwangi: Pentas Keliling, Bimbingan Studi Teater (BST), Siliwangi Monologue Event (SME), dan Resital.",
};

async function ProgramGridContent() {
  await connection();
  const productions = await getProductions({ limit: 50 });

  return (
    <section className="bg-surface-alt py-14 sm:py-20 lg:py-24 border-t border-border-subtle">
      <div className="editorial-container divide-y divide-border-subtle">
        {PROGRAMS.map((program, idx) => {
          const matchingCount = productions.filter(
            (prod) => prod.program_category === program.category
          ).length;

          const resolvedImage =
            program.coverImage || ORGANIZATION_IDENTITY.heroImagePath;
          const reverseDesktop = idx % 2 === 1;

          return (
            <article
              key={program.slug}
              className="group py-10 first:pt-0 last:pb-0 lg:py-14"
            >
              <Link
                href={`/program/${program.slug}`}
                className="grid grid-cols-1 lg:grid-cols-12 gap-y-6 lg:gap-x-10 items-center"
              >
                <div
                  className={`lg:col-span-6 relative w-full aspect-[16/10] overflow-hidden bg-elevated border border-border-subtle ${
                    reverseDesktop ? "lg:order-2" : ""
                  }`}
                >
                  <Image
                    src={resolvedImage}
                    alt={`Dokumentasi program ${program.title}`}
                    fill
                    sizes="(max-width: 1024px) 94vw, 44vw"
                    className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.02]"
                  />
                </div>

                <div
                  className={`lg:col-span-6 space-y-3.5 ${
                    reverseDesktop ? "lg:order-1" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 text-xs">
                    <span className="numeric-tabular font-medium text-accent-gold">
                      Program {program.orderLabel}
                    </span>
                    {matchingCount > 0 ? (
                      <span className="numeric-tabular text-text-muted">
                        {matchingCount} arsip pementasan
                      </span>
                    ) : null}
                  </div>

                  <h2 className="font-display font-medium text-[28px] lg:text-[38px] leading-[1.08] tracking-[-0.02em] text-text-primary group-hover:text-accent-red-text transition-colors duration-200">
                    {program.title}
                  </h2>

                  <p className="font-display italic text-base sm:text-lg text-text-primary/90 leading-[1.38]">
                    {program.tagline}
                  </p>

                  <p className="text-sm sm:text-[15px] text-text-secondary leading-[1.68] max-w-[52ch]">
                    {program.summary}
                  </p>

                  <span className="inline-block pt-1 text-sm font-medium text-text-primary border-b border-border-control pb-0.5 transition-colors duration-200 group-hover:text-accent-red-text group-hover:border-accent-red-text">
                    Baca rincian &amp; galeri {program.shortTitle}
                  </span>
                </div>
              </Link>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default function ProgramDirectoryPage() {
  return (
    <PublicShell>
      <section className="bg-canvas pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-36 lg:pb-20">
        <div className="editorial-container space-y-4 max-w-3xl">
          <h1 className="font-display font-medium text-[38px] sm:text-[52px] lg:text-[66px] leading-[1.02] tracking-[-0.025em] text-text-primary text-balance">
            Program Kerja
          </h1>
          <p className="text-[15px] sm:text-base lg:text-[17px] leading-[1.68] text-text-secondary max-w-[58ch]">
            Empat agenda utama UKM Teater 28 dari tur pementasan lintas kota,
            pembinaan calon anggota, kompetisi monolog nasional, hingga ujian
            resital.
          </p>
        </div>
      </section>

      <Suspense
        fallback={
          <section className="bg-surface-alt py-20 border-t border-border-subtle">
            <div className="editorial-container text-sm text-text-secondary">
              Memuat daftar program kerja...
            </div>
          </section>
        }
      >
        <ProgramGridContent />
      </Suspense>
    </PublicShell>
  );
}
