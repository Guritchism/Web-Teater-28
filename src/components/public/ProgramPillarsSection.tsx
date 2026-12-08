import Image from "next/image";
import Link from "next/link";

export interface ProgramPillarItem {
  slug: string;
  orderLabel: string;
  title: string;
  summary: string;
  imageSrc: string;
  imageAlt: string;
  archiveCount?: number;
}

interface ProgramPillarsSectionProps {
  pillars: ProgramPillarItem[];
}

export function ProgramPillarsSection({ pillars }: ProgramPillarsSectionProps) {
  const [flagship, ...supporting] = pillars;

  return (
    <section
      id="program"
      aria-labelledby="program-pillars-heading"
      className="scroll-mt-20 bg-canvas border-t border-border-subtle py-16 sm:py-24 lg:py-32"
    >
      <div className="editorial-container space-y-12 lg:space-y-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border-subtle pb-6">
          <div className="space-y-2">
            <h2
              id="program-pillars-heading"
              className="font-display font-medium text-[32px] sm:text-[42px] lg:text-[50px] leading-[1.04] tracking-[-0.02em] text-text-primary"
            >
              Program Kerja
            </h2>
            <p className="text-sm sm:text-[15px] text-text-secondary max-w-[52ch] leading-[1.6]">
              Pentas Keliling, Bimbingan Studi Teater, Siliwangi Monologue Event,
              dan Ujian Resital.
            </p>
          </div>

          <Link
            href="/program"
            className="editorial-arrow-link shrink-0 self-start sm:self-end"
          >
            Halaman program
          </Link>
        </div>

        {flagship ? (
          <article className="group">
            <Link
              href={`/program/${flagship.slug}`}
              className="grid grid-cols-1 lg:grid-cols-12 gap-y-6 lg:gap-x-10 items-center"
            >
              <div className="lg:col-span-7 relative w-full aspect-[16/10] overflow-hidden bg-surface-alt border border-border-subtle">
                <Image
                  src={flagship.imageSrc}
                  alt={flagship.imageAlt}
                  fill
                  sizes="(max-width: 1024px) 94vw, 50vw"
                  className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.02]"
                />
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div className="flex items-center justify-between gap-4 text-xs">
                  <span className="numeric-tabular font-medium text-accent-gold">
                    {flagship.orderLabel} · Program Utama
                  </span>
                  {flagship.archiveCount && flagship.archiveCount > 0 ? (
                    <span className="numeric-tabular text-text-muted">
                      {flagship.archiveCount} arsip pementasan
                    </span>
                  ) : null}
                </div>

                <h3 className="font-display font-medium text-[32px] lg:text-[42px] leading-[1.06] tracking-[-0.02em] text-text-primary transition-colors duration-200 group-hover:text-accent-red-text">
                  {flagship.title}
                </h3>

                <p className="text-sm sm:text-[15px] leading-[1.7] text-text-secondary max-w-[46ch]">
                  {flagship.summary}
                </p>

                <span className="inline-block pt-1 text-sm font-medium text-text-primary border-b border-border-control pb-0.5 transition-colors duration-200 group-hover:text-accent-red-text group-hover:border-accent-red-text">
                  Buka dokumentasi Pentas Keliling
                </span>
              </div>
            </Link>
          </article>
        ) : null}

        {supporting.length > 0 ? (
          <div className="pt-10 border-t border-border-subtle grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-10">
            {supporting.map((pillar) => (
              <article key={pillar.slug} className="group">
                <Link
                  href={`/program/${pillar.slug}`}
                  className="block space-y-4"
                >
                  <div className="relative w-full aspect-[16/10] overflow-hidden bg-surface-alt border border-border-subtle">
                    <Image
                      src={pillar.imageSrc}
                      alt={pillar.imageAlt}
                      fill
                      sizes="(max-width: 768px) 94vw, 28vw"
                      className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.02]"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-3 text-xs">
                      <span className="numeric-tabular font-medium text-accent-gold">
                        {pillar.orderLabel}
                      </span>
                      {pillar.archiveCount && pillar.archiveCount > 0 ? (
                        <span className="numeric-tabular text-text-muted">
                          {pillar.archiveCount} arsip
                        </span>
                      ) : null}
                    </div>

                    <h3 className="font-display font-medium text-[24px] lg:text-[26px] leading-[1.14] tracking-[-0.015em] text-text-primary transition-colors duration-200 group-hover:text-accent-red-text">
                      {pillar.title}
                    </h3>

                    <p className="text-sm leading-[1.65] text-text-secondary line-clamp-3">
                      {pillar.summary}
                    </p>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
