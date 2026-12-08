import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin-guard";
import { getAdminEventsData } from "@/lib/queries/admin";
import { AdminShell } from "@/components/admin/AdminShell";
import { EventsManagerClient } from "@/components/admin/EventsManagerClient";

export const metadata: Metadata = {
  title: "Acara & Jadwal · Panel Panitia",
  robots: {
    index: false,
    follow: false,
  },
};

async function AdminEventsContent() {
  await connection();
  const [staff, data] = await Promise.all([
    requireAdmin(),
    getAdminEventsData(),
  ]);

  return (
    <AdminShell
      staff={staff}
      title="Acara, Jadwal & Harga Tiket"
      subtitle="Buat pementasan, tentukan jadwal sesi beserta harga umum dan kuota kursi dalam satu langkah."
    >
      <EventsManagerClient initialData={data} />
    </AdminShell>
  );
}

export default function AdminEventsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-canvas text-text-muted flex items-center justify-center text-sm">
          Memuat daftar acara dan jadwal...
        </div>
      }
    >
      <AdminEventsContent />
    </Suspense>
  );
}
