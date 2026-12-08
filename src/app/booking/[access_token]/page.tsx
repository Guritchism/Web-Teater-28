import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getBookingByAccessToken } from "@/lib/queries/ticketing";
import { generateTicketQrDataUrl } from "@/lib/utils/qrcode";
import { PublicShell } from "@/components/layout/PublicShell";
import { BookingStatusClient } from "@/components/ticketing/BookingStatusClient";

export const metadata: Metadata = {
  title: "Status Pesanan & E-Tiket",
  description:
    "Pantau status pembayaran, unggah bukti transfer, dan unduh kartu e-tiket resmi UKM Teater 28.",
  robots: {
    index: false,
    follow: false,
  },
};

async function BookingDetailContent({
  params,
}: {
  params: Promise<{ access_token: string }>;
}) {
  await connection();
  const { access_token } = await params;
  const booking = await getBookingByAccessToken(access_token);

  if (!booking) {
    notFound();
  }

  const ticketQrMap: Record<string, string> = {};
  if (booking.status === "paid" && booking.tickets.length > 0) {
    const entries = await Promise.all(
      booking.tickets.map(async (ticket) => {
        const dataUrl = await generateTicketQrDataUrl(ticket.ticket_code, {
          width: 420,
          margin: 4,
        });
        return [ticket.ticket_code, dataUrl] as const;
      })
    );
    for (const [code, dataUrl] of entries) {
      ticketQrMap[code] = dataUrl;
    }
  }

  return (
    <section className="bg-surface-alt py-12 sm:py-16 lg:py-20 border-t border-border-subtle">
      <div className="editorial-container">
        <BookingStatusClient booking={booking} ticketQrMap={ticketQrMap} />
      </div>
    </section>
  );
}

export default function BookingDetailPage({
  params,
}: {
  params: Promise<{ access_token: string }>;
}) {
  return (
    <PublicShell>
      <section className="bg-canvas pt-24 pb-10 sm:pt-28 sm:pb-12 lg:pt-36 lg:pb-16">
        <div className="editorial-container space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-subtle pb-4">
            <Link
              href="/tiket"
              className="min-h-[36px] inline-flex items-center text-xs font-medium uppercase tracking-[0.14em] text-text-secondary hover:text-text-primary transition-colors duration-200"
            >
              ← Halaman Tiket
            </Link>
            <Link
              href="/cek-tiket"
              className="min-h-[36px] inline-flex items-center text-xs font-medium uppercase tracking-[0.14em] text-text-secondary hover:text-text-primary transition-colors duration-200"
            >
              Lacak Pesanan Lain →
            </Link>
          </div>

          <h1 className="font-display font-medium text-[34px] sm:text-[46px] lg:text-[56px] leading-[1.04] tracking-[-0.025em] text-text-primary">
            Status Pesanan &amp; E-Tiket
          </h1>
        </div>
      </section>

      <Suspense
        fallback={
          <section className="bg-surface-alt py-20 border-t border-border-subtle">
            <div className="editorial-container text-sm text-text-secondary">
              Memuat status pesanan dan detail e-tiket...
            </div>
          </section>
        }
      >
        <BookingDetailContent params={params} />
      </Suspense>
    </PublicShell>
  );
}
