import type { Metadata } from "next";
import Link from "next/link";
import { ORGANIZATION_IDENTITY } from "@/data/organization";
import { PublicShell } from "@/components/layout/PublicShell";
import { LookupFormClient } from "@/components/ticketing/LookupFormClient";

export const metadata: Metadata = {
  title: "Cek Tiket & Lacak Pesanan",
  description:
    "Lacak kembali status pembayaran dan kartu e-tiket UKM Teater 28 menggunakan Kode Booking dan No. WhatsApp atau Email.",
};

export default function CekTiketPage() {
  return (
    <PublicShell>
      <section className="bg-canvas pt-24 pb-10 sm:pt-28 sm:pb-14 lg:pt-36 lg:pb-16">
        <div className="editorial-container space-y-6">
          <div className="border-b border-border-subtle pb-4">
            <Link
              href="/tiket"
              className="min-h-[44px] inline-flex items-center text-sm font-medium text-text-secondary hover:text-text-primary transition-colors duration-200"
            >
              ← Halaman Tiket
            </Link>
          </div>

          <div className="space-y-3 max-w-2xl">
            <h1 className="font-display font-medium text-[36px] sm:text-[50px] lg:text-[62px] leading-[1.02] tracking-[-0.025em] text-text-primary">
              Cek Tiket &amp; Lacak Pesanan
            </h1>
            <p className="text-sm sm:text-[15px] lg:text-base leading-[1.68] text-text-secondary max-w-[58ch]">
              Masukkan{" "}
              <strong className="font-medium text-text-primary">
                Kode Booking
              </strong>{" "}
              beserta{" "}
              <strong className="font-medium text-text-primary">
                No. WhatsApp atau Email
              </strong>{" "}
              pendaftaran untuk membuka status pembayaran atau mengunduh e-tiket.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-surface-alt py-12 sm:py-16 lg:py-24 border-t border-border-subtle">
        <div className="editorial-container grid grid-cols-1 lg:grid-cols-12 gap-y-8 lg:gap-x-10 items-start">
          <div className="lg:col-span-8">
            <LookupFormClient />
          </div>

          <div className="lg:col-span-4 space-y-3 border-t lg:border-t-0 lg:border-l border-border-subtle pt-6 lg:pt-0 lg:pl-8 text-xs text-text-secondary">
            <p className="text-text-primary font-medium uppercase tracking-[0.12em]">
              Privasi E-Tiket
            </p>
            <p className="leading-[1.65]">
              Pencarian memerlukan kecocokan dua data sekaligus agar tautan
              pribadi dan QR Code e-tiket Anda tetap terlindungi.
            </p>
            <div className="pt-3 border-t border-border-subtle">
              <a
                href={ORGANIZATION_IDENTITY.humasWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="numeric-tabular inline-flex items-center min-h-[44px] text-text-primary hover:text-accent-red-text transition-colors duration-200"
              >
                Kendala akses? Hubungi Humas ({ORGANIZATION_IDENTITY.humasPhone})
              </a>
            </div>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
