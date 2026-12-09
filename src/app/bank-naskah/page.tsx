import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { getScriptBankCatalog } from "@/lib/services/google-drive";
import { PublicShell } from "@/components/layout/PublicShell";
import { ScriptBankCatalog } from "@/components/public/ScriptBankCatalog";

export const metadata: Metadata = {
  title: "Bank Naskah",
  description:
    "Katalog terbuka naskah monolog, drama, cerpen, dan puisi UKM Teater 28 Universitas Siliwangi. Baca pratinjau PDF langsung atau unduh bebas tanpa login.",
};

async function ScriptBankContent() {
  await connection();
  const result = await getScriptBankCatalog();
  return <ScriptBankCatalog result={result} />;
}

export default function BankNaskahPage() {
  return (
    <PublicShell>
      <section className="bg-canvas pt-24 pb-10 sm:pt-28 sm:pb-14 lg:pt-36 lg:pb-16">
        <div className="editorial-container space-y-3 max-w-3xl">
          <h1 className="font-display font-medium text-[38px] sm:text-[52px] lg:text-[66px] leading-[1.02] tracking-[-0.025em] text-text-primary">
            Bank Naskah
          </h1>
          <p className="text-[15px] sm:text-base lg:text-[17px] leading-[1.68] text-text-secondary max-w-[58ch]">
            Pustaka terbuka naskah monolog, drama, cerpen, dan puisi dalam
            format PDF yang dapat dibaca langsung atau diunduh bebas tanpa
            login.
          </p>
        </div>
      </section>

      <section className="bg-surface-alt py-12 sm:py-16 lg:py-24 border-t border-border-subtle">
        <div className="editorial-container">
          <Suspense
            fallback={
              <div className="py-8 border-y border-border-subtle text-sm text-text-secondary">
                Menyinkronkan daftar naskah PDF dari Google Drive...
              </div>
            }
          >
            <ScriptBankContent />
          </Suspense>
        </div>
      </section>
    </PublicShell>
  );
}
