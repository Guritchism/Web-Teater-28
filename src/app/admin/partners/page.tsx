import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin-guard";
import { getAdminPartnersData } from "@/lib/queries/admin";
import { AdminShell } from "@/components/admin/AdminShell";
import { PartnersManagerClient } from "@/components/admin/PartnersManagerClient";

export const metadata: Metadata = {
  title: "Kolektif Sekolah (Master QR) · Panel Admin",
  robots: {
    index: false,
    follow: false,
  },
};

async function AdminPartnersContent() {
  await connection();
  const [staff, data] = await Promise.all([
    requireAdmin(),
    getAdminPartnersData(),
  ]);

  return (
    <AdminShell
      staff={staff}
      title="Rombongan Sekolah & Mitra"
      subtitle="Catat rombongan sekolah atau instansi, cetak 1 kartu Master QR untuk seluruh rombongan, dan pantau jumlah siswa yang sudah masuk."
    >
      <PartnersManagerClient initialData={data} />
    </AdminShell>
  );
}

export default function AdminPartnersPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-canvas text-text-muted flex items-center justify-center text-sm">
          Memuat data kolektif sekolah...
        </div>
      }
    >
      <AdminPartnersContent />
    </Suspense>
  );
}
