import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";

import { AdminShell } from "@/components/admin/AdminShell";
import { GateScannerClient } from "@/components/admin/GateScannerClient";
import { requireGateStaff } from "@/lib/auth/admin-guard";
import { getScannerSessionsData } from "@/lib/queries/scanner";

export const metadata: Metadata = {
  title: "Scan Tiket Masuk · Panel Panitia UKM Teater 28",
  robots: { index: false, follow: false },
};

async function ScannerContent() {
  await connection();
  const staff = await requireGateStaff();
  const sessions = await getScannerSessionsData();

  return (
    <AdminShell
      staff={staff}
      title="Scan Tiket Masuk"
      subtitle="Pindai QR Code e-tiket penonton maupun kartu Master QR rombongan sekolah di pintu masuk gedung."
    >
      <GateScannerClient initialSessions={sessions} />
    </AdminShell>
  );
}

export default function AdminScannerPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#02070E] px-6 py-12 text-sm text-[#A6A8AB]">
          Menyiapkan Gate Scanner...
        </div>
      }
    >
      <ScannerContent />
    </Suspense>
  );
}
