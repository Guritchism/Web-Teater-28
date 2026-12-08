import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin-guard";
import { getAdminSettingsData } from "@/lib/queries/admin";
import { AdminShell } from "@/components/admin/AdminShell";
import { SettingsManagerClient } from "@/components/admin/SettingsManagerClient";

export const metadata: Metadata = {
  title: "Rekening & Petugas · Panel Panitia",
  robots: {
    index: false,
    follow: false,
  },
};

async function AdminSettingsContent() {
  await connection();
  const [staff, data] = await Promise.all([
    requireAdmin(),
    getAdminSettingsData(),
  ]);

  return (
    <AdminShell
      staff={staff}
      title="Rekening Pembayaran & Akun Petugas"
      subtitle="Atur nomor rekening dan QRIS untuk penerimaan pembayaran tiket, tombol pendaftaran anggota, serta akun petugas scan pintu."
    >
      <SettingsManagerClient initialData={data} currentUserId={staff.id} />
    </AdminShell>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-canvas text-text-muted flex items-center justify-center text-sm">
          Memuat pengaturan sistem...
        </div>
      }
    >
      <AdminSettingsContent />
    </Suspense>
  );
}
