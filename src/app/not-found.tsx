import Link from "next/link";
import { PublicShell } from "@/components/layout/PublicShell";

export default function NotFound() {
  return (
    <PublicShell>
      <section className="bg-canvas pt-32 pb-24 sm:pt-40 sm:pb-32">
        <div className="editorial-container max-w-2xl space-y-6">
          <h1 className="font-display font-medium text-[38px] sm:text-[52px] leading-[1.04] tracking-[-0.025em] text-text-primary text-balance">
            Halaman tidak ditemukan (404).
          </h1>
          <p className="text-sm sm:text-base leading-[1.7] text-text-secondary max-w-[52ch]">
            Tautan mungkin sudah berubah, acara sudah ditutup, atau alamat yang
            dimasukkan kurang tepat. Kembali ke beranda atau jelajahi arsip
            pementasan UKM Teater 28.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-border-subtle">
            <Link href="/" className="btn-primary-action">
              Kembali ke beranda
            </Link>
            <Link href="/tiket" className="btn-editorial">
              Pesan tiket
            </Link>
            <Link href="/karya" className="editorial-arrow-link">
              Arsip karya
            </Link>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
