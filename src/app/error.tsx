"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled route error:", error);
  }, [error]);

  return (
    <main className="min-h-screen bg-canvas text-text-primary flex items-center justify-center px-5 py-16">
      <div className="w-full max-w-lg border border-border-subtle bg-surface-alt p-8 sm:p-10 space-y-5">
        <h1 className="font-display font-medium text-3xl sm:text-4xl leading-[1.1] text-text-primary">
          Terjadi gangguan saat memuat halaman.
        </h1>
        <p className="text-sm text-text-secondary leading-[1.65]">
          Muat ulang halaman ini. Jika kendala terus berlanjut, kembali ke
          beranda atau hubungi Humas UKM Teater 28.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-border-subtle">
          <button
            type="button"
            onClick={() => reset()}
            className="btn-primary-action"
          >
            Muat ulang
          </button>
          <Link href="/" className="btn-editorial">
            Ke beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
