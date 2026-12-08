import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import Image from "next/image";
import Link from "next/link";
import { ORGANIZATION_IDENTITY } from "@/data/organization";
import { getPublicTicketingEvents } from "@/lib/queries/ticketing";
import { formatRupiah, formatSessionRangeWib } from "@/lib/utils/format";
import { PublicShell } from "@/components/layout/PublicShell";

export const metadata: Metadata = {
  title: "Pementasan & Tiket",
  description:
    "Jadwal pementasan aktif, pemesanan tiket resmi, dan arsip pertunjukan UKM Teater 28 Universitas Siliwangi.",
};

async function TiketDynamicContent() {
  await connection();
  const events = await getPublicTicketingEvents();
  const activeEvents = events.filter((event) => event.status === "published");
  const closedEvents = events.filter((event) => event.status === "closed");

  const featuredEvent = activeEvents[0] ?? null;
  const otherActiveEvents = activeEvents.slice(1);

  const featuredPrices = featuredEvent
    ? featuredEvent.sessions
        .flatMap((s) => s.tiers.filter((t) => t.is_open).map((t) => t.price))
    : [];
  const featuredRegularPrice =
    featuredPrices.length > 0 ? Math.min(...featuredPrices) : null;

  return (
    <>
      {/* 1. PEMENTASAN AKTIF ATAU JEDA MUSIM */}
      <section className="bg-surface-alt py-12 sm:py-16 lg:py-24 border-t border-border-subtle">
        <div className="editorial-container space-y-12">
          {featuredEvent ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-8 lg:gap-x-10 items-start">
              <div className="lg:col-span-5">
                <div className="relative w-full aspect-[16/10] lg:aspect-[4/5] bg-elevated border border-border-subtle overflow-hidden">
                  <Image
                    src={
                      featuredEvent.poster_url ||
                      ORGANIZATION_IDENTITY.heroImagePath
                    }
                    alt={`Poster pementasan ${featuredEvent.title}`}
                    fill
                    priority
                    sizes="(max-width: 1024px) 94vw, 36vw"
                    className="object-cover"
                  />
                </div>
              </div>

              <div className="lg:col-span-7 space-y-6">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="badge-gold">Penjualan Dibuka</span>
                    <span className="numeric-tabular text-xs font-medium uppercase tracking-[0.12em] text-text-secondary">
                      {featuredEvent.sessions.length} Sesi
                    </span>
                  </div>

                  <h2 className="text-balance font-display font-medium text-[32px] sm:text-[42px] lg:text-[48px] leading-[1.06] tracking-[-0.02em] text-text-primary">
                    {featuredEvent.title}
                  </h2>

                  {featuredEvent.director ? (
                    <p className="text-sm text-text-secondary">
                      Sutradara:{" "}
                      <span className="text-text-primary font-medium">
                        {featuredEvent.director}
                      </span>
                    </p>
                  ) : null}
                </div>

                {featuredEvent.synopsis ? (
                  <p className="text-sm sm:text-[15px] text-text-secondary leading-[1.7] line-clamp-4 max-w-[60ch]">
                    {featuredEvent.synopsis}
                  </p>
                ) : null}

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 py-5 border-y border-border-subtle text-sm">
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-text-muted">
                      Jadwal Sesi
                    </dt>
                    <dd className="numeric-tabular mt-1 text-text-primary">
                      {formatSessionRangeWib(
                        featuredEvent.sessions.map((s) => s.session_datetime)
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-text-muted">
                      Lokasi
                    </dt>
                    <dd className="mt-1 text-text-primary">
                      {featuredEvent.venue || "Gedung Kesenian"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-text-muted">
                      Harga Tiket Umum
                    </dt>
                    <dd className="numeric-tabular mt-1 text-text-primary font-medium">
                      {featuredRegularPrice === null
                        ? "Lihat di halaman acara"
                        : featuredRegularPrice === 0
                          ? "Gratis"
                          : `${formatRupiah(featuredRegularPrice)} / tiket`}
                      <span className="block text-xs font-normal text-text-secondary mt-0.5">
                        Tersedia tarif pelajar dengan kode kupon
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-text-muted">
                      Ketersediaan
                    </dt>
                    <dd className="numeric-tabular mt-1 text-accent-gold font-medium">
                      {featuredEvent.total_remaining_quota > 0
                        ? `${featuredEvent.total_remaining_quota} Tiket Tersisa`
                        : "Kuota Penuh"}
                    </dd>
                  </div>
                </dl>

                <div className="pt-1">
                  <Link
                    href={`/event/${featuredEvent.slug}`}
                    className="btn-primary-action w-full sm:w-auto"
                  >
                    Pesan tiket
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="border border-border-subtle bg-canvas p-6 sm:p-10 max-w-2xl space-y-5">
              <h2 className="text-balance font-display font-medium text-[26px] sm:text-[34px] leading-[1.14] tracking-[-0.015em] text-text-primary">
                Belum ada pementasan yang membuka penjualan tiket saat ini.
              </h2>
              <p className="text-sm sm:text-[15px] text-text-secondary leading-[1.7]">
                Loket akan dibuka kembali saat jadwal produksi berikutnya
                diumumkan. Untuk kerja sama apresiasi kolektif sekolah, hubungi
                Humas UKM Teater 28.
              </p>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-4 border-t border-border-subtle">
                <Link href="/karya" className="editorial-arrow-link">
                  Buka arsip karya
                </Link>
                <a
                  href={ORGANIZATION_IDENTITY.humasWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="numeric-tabular min-h-[44px] inline-flex items-center text-sm font-medium text-text-secondary hover:text-accent-red-text transition-colors duration-200"
                >
                  Hubungi Humas ({ORGANIZATION_IDENTITY.humasPhone})
                </a>
              </div>
            </div>
          )}

          {otherActiveEvents.length > 0 ? (
            <div className="pt-8 border-t border-border-subtle space-y-6">
              <h3 className="font-display font-medium text-2xl text-text-primary">
                Pementasan Aktif Lainnya
              </h3>
              <ul className="divide-y divide-border-subtle border-y border-border-subtle">
                {otherActiveEvents.map((item) => (
                  <li
                    key={item.id}
                    className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <h4 className="font-display font-medium text-xl sm:text-2xl text-text-primary">
                        {item.title}
                      </h4>
                      <p className="numeric-tabular text-xs text-text-secondary">
                        {formatSessionRangeWib(
                          item.sessions.map((s) => s.session_datetime)
                        )}{" "}
                        · {item.venue || "Gedung Kesenian"} · Sisa{" "}
                        {item.total_remaining_quota} tiket
                      </p>
                    </div>
                    <Link
                      href={`/event/${item.slug}`}
                      className="btn-primary-action w-full sm:w-auto shrink-0"
                    >
                      Pesan Tiket
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </section>

      {/* 2. ARSIP PEMENTASAN SELESAI */}
      {closedEvents.length > 0 ? (
        <section className="bg-canvas py-14 sm:py-20 lg:py-24 border-t border-border-subtle">
          <div className="editorial-container space-y-8 lg:space-y-10">
            <h2 className="font-display font-medium text-[28px] sm:text-[36px] leading-[1.1] tracking-[-0.015em] text-text-primary">
              Pementasan Sebelumnya
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
              {closedEvents.map((item) => (
                <article key={item.id} className="group">
                  <Link href={`/event/${item.slug}`} className="block space-y-3">
                    <div className="relative w-full aspect-[16/10] overflow-hidden bg-surface-alt border border-border-subtle">
                      <Image
                        src={
                          item.poster_url || ORGANIZATION_IDENTITY.heroImagePath
                        }
                        alt={`Poster arsip ${item.title}`}
                        fill
                        sizes="(max-width: 640px) 94vw, (max-width: 1024px) 46vw, 28vw"
                        className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.02]"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="truncate text-text-secondary">
                          {item.venue || "UKM Teater 28"}
                        </span>
                        <span className="text-text-muted shrink-0">Selesai</span>
                      </div>
                      <h3 className="font-display font-medium text-2xl leading-[1.15] text-text-primary group-hover:text-accent-red-text transition-colors duration-200">
                        {item.title}
                      </h3>
                      <p className="numeric-tabular text-xs text-text-secondary">
                        {formatSessionRangeWib(
                          item.sessions.map((s) => s.session_datetime)
                        )}
                      </p>
                    </div>
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}

export default function TiketPage() {
  return (
    <PublicShell>
      <section className="bg-canvas pt-24 pb-10 sm:pt-28 sm:pb-14 lg:pt-36 lg:pb-16">
        <div className="editorial-container flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <h1 className="font-display font-medium text-[38px] sm:text-[52px] lg:text-[66px] leading-[1.02] tracking-[-0.025em] text-text-primary">
              Pementasan &amp; Tiket
            </h1>
            <p className="text-[15px] sm:text-base text-text-secondary leading-[1.65] max-w-[54ch]">
              Pemesanan tiket resmi berbasis sesi pertunjukan dengan sistem free
              seating dan kartu e-tiket QR Code.
            </p>
          </div>

          <Link
            href="/cek-tiket"
            className="editorial-arrow-link shrink-0 self-start sm:self-end"
          >
            Cek &amp; unduh e-tiket
          </Link>
        </div>
      </section>

      <Suspense
        fallback={
          <section className="bg-surface-alt py-20 border-t border-border-subtle">
            <div className="editorial-container text-sm text-text-secondary">
              Memuat jadwal pementasan dan ketersediaan tiket...
            </div>
          </section>
        }
      >
        <TiketDynamicContent />
      </Suspense>
    </PublicShell>
  );
}
