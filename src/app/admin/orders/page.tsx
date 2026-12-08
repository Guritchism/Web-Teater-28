import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin-guard";
import { getAdminOrdersData } from "@/lib/queries/admin";
import { AdminShell } from "@/components/admin/AdminShell";
import { OrdersManagerClient } from "@/components/admin/OrdersManagerClient";

export const metadata: Metadata = {
  title: "Verifikasi & Kasir · Panel Panitia",
  robots: {
    index: false,
    follow: false,
  },
};

async function AdminOrdersContent() {
  await connection();
  const [staff, data] = await Promise.all([
    requireAdmin(),
    getAdminOrdersData(),
  ]);

  const waitingCount = data.orders.filter(
    (o) => o.status === "waiting_verification"
  ).length;

  return (
    <AdminShell
      staff={staff}
      title="Verifikasi Transfer & Kasir Tunai"
      subtitle="Periksa bukti transfer pembeli, setujui agar e-tiket langsung terbit, atau catat pembelian tunai di lokasi."
      pendingReviewCount={waitingCount}
    >
      <OrdersManagerClient initialData={data} />
    </AdminShell>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-canvas text-text-muted flex items-center justify-center text-sm">
          Memuat daftar pesanan dan kasir...
        </div>
      }
    >
      <AdminOrdersContent />
    </Suspense>
  );
}
