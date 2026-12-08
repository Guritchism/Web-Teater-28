import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin-guard";
import { getAdminContentData } from "@/lib/queries/admin";
import { AdminShell } from "@/components/admin/AdminShell";
import { ContentManagerClient } from "@/components/admin/ContentManagerClient";

export const metadata: Metadata = {
  title: "Konten Website · Panel Panitia",
  robots: {
    index: false,
    follow: false,
  },
};

async function AdminContentManagement() {
  await connection();
  const [staff, data] = await Promise.all([
    requireAdmin(),
    getAdminContentData(),
  ]);

  return (
    <AdminShell
      staff={staff}
      title="Konten Website"
      subtitle="Kelola struktur pengurus per dimensi, Visi & Misi periode aktif, arsip karya pementasan, pengumuman, dan pembaruan daftar Bank Naskah serta Playlist YouTube."
    >
      <ContentManagerClient initialData={data} />
    </AdminShell>
  );
}

export default function AdminContentPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-canvas text-text-muted flex items-center justify-center text-sm">
          Memuat pengelolaan konten website...
        </div>
      }
    >
      <AdminContentManagement />
    </Suspense>
  );
}
