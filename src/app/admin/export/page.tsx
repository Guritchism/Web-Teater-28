import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";

import { AdminShell } from "@/components/admin/AdminShell";
import { ExportManagerClient } from "@/components/admin/ExportManagerClient";
import { requireAdmin } from "@/lib/auth/admin-guard";
import { getExportReportData } from "@/lib/queries/export";

export const metadata: Metadata = {
  title: "Laporan Excel · Panel Panitia UKM Teater 28",
  robots: { index: false, follow: false },
};

interface ExportPageProps {
  searchParams: Promise<{
    eventId?: string;
    sessionId?: string;
  }>;
}

async function ExportContent({ searchParams }: ExportPageProps) {
  await connection();
  const staff = await requireAdmin();
  const resolved = await searchParams;
  const data = await getExportReportData({
    eventId: resolved.eventId,
    sessionId: resolved.sessionId,
  });

  return (
    <AdminShell
      staff={staff}
      title="Laporan Excel (.xlsx)"
      subtitle="Unduh rekap lengkap pemasukan, transaksi online & tunai, rombongan sekolah, serta daftar kehadiran penonton."
    >
      <ExportManagerClient data={data} />
    </AdminShell>
  );
}

export default function AdminExportPage({ searchParams }: ExportPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#02070E] px-6 py-12 text-sm text-[#A6A8AB]">
          Menyiapkan laporan ekspor...
        </div>
      }
    >
      <ExportContent searchParams={searchParams} />
    </Suspense>
  );
}
