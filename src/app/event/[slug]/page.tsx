import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ORGANIZATION_IDENTITY } from "@/data/organization";
import { getEventDetailBySlug } from "@/lib/queries/ticketing";
import { PublicShell } from "@/components/layout/PublicShell";
import { EventCheckoutClient } from "@/components/ticketing/EventCheckoutClient";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const event = await getEventDetailBySlug(slug);
  if (!event) {
    return {
      title: "Pementasan Tidak Ditemukan",
      description:
        "Pemesanan tiket resmi pementasan UKM Teater 28 Universitas Siliwangi.",
    };
  }

  const description =
    event.synopsis?.trim() ||
    `Pesan tiket resmi pementasan ${event.title} di ${event.venue || "Gedung Kesenian"}, UKM Teater 28 Universitas Siliwangi.`;
  const ogImage = event.poster_url || ORGANIZATION_IDENTITY.heroImagePath;

  return {
    title: `${event.title} · Pesan Tiket`,
    description,
    openGraph: {
      title: `${event.title} · UKM Teater 28`,
      description,
      images: ogImage ? [{ url: ogImage, alt: `Poster ${event.title}` }] : undefined,
    },
  };
}

async function EventDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  const { slug } = await params;
  const event = await getEventDetailBySlug(slug);

  if (!event) {
    notFound();
  }

  return (
    <>
      <section className="bg-canvas pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-36 lg:pb-20">
        <div className="editorial-container space-y-8 lg:space-y-10">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-subtle pb-4">
            <Link
              href="/tiket"
              className="min-h-[44px] inline-flex items-center text-sm font-medium text-text-secondary hover:text-text-primary transition-colors duration-200"
            >
              ← Daftar pementasan
            </Link>
            {event.status === "published" ? (
              <span className="badge-gold">Pemesanan Dibuka</span>
            ) : (
              <span className="text-xs font-medium uppercase tracking-[0.12em] text-text-muted">
                Acara Selesai
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-8 lg:gap-x-10 items-start">
            <div className="lg:col-span-4">
              <div className="relative w-full aspect-[16/10] lg:aspect-[4/5] bg-surface-alt border border-border-subtle overflow-hidden">
                <Image
                  src={event.poster_url || ORGANIZATION_IDENTITY.heroImagePath}
                  alt={`Poster lakon ${event.title}`}
                  fill
                  priority
                  sizes="(max-width: 1024px) 94vw, 28vw"
                  className="object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-8 space-y-6">
              <div className="space-y-3">
                <h1 className="text-balance font-display font-medium text-[34px] sm:text-[46px] lg:text-[56px] leading-[1.04] tracking-[-0.025em] text-text-primary">
                  {event.title}
                </h1>

                <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-sm text-text-secondary">
                  {event.director ? (
                    <span>
                      Sutradara:{" "}
                      <strong className="font-medium text-text-primary">
                        {event.director}
                      </strong>
                    </span>
                  ) : null}
                  {event.venue ? (
                    <span>
                      Venue:{" "}
                      <strong className="font-medium text-text-primary">
                        {event.venue}
                      </strong>
                    </span>
                  ) : null}
                </div>
              </div>

              {event.synopsis ? (
                <p className="border-t border-border-subtle pt-5 text-sm sm:text-[15px] lg:text-base text-text-secondary leading-[1.72] whitespace-pre-line max-w-[62ch]">
                  {event.synopsis}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-surface-alt py-14 sm:py-20 lg:py-24 border-t border-border-subtle">
        <div className="editorial-container">
          <EventCheckoutClient event={event} />
        </div>
      </section>
    </>
  );
}

export default function EventDetailPage({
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
              Memuat detail pementasan dan ketersediaan kuota...
            </div>
          </section>
        }
      >
        <EventDetailContent params={params} />
      </Suspense>
    </PublicShell>
  );
}
