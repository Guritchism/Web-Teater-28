import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminShell } from "@/components/admin/AdminShell";
import { CouponsManagerClient } from "@/components/admin/CouponsManagerClient";
import type { Event, TicketCoupon } from "@/types/database";

export const metadata: Metadata = {
  title: "Kupon Harga · Panel Admin",
  robots: {
    index: false,
    follow: false,
  },
};

async function AdminCouponsContent() {
  await connection();
  const staff = await requireAdmin();
  const admin = createAdminClient();

  const [{ data: couponsRaw }, { data: eventsRaw }] = await Promise.all([
    admin
      .from("ticket_coupons")
      .select("*")
      .order("created_at", { ascending: false }),
    admin
      .from("events")
      .select("id, title, status")
      .order("created_at", { ascending: false }),
  ]);

  const coupons = (couponsRaw ?? []) as TicketCoupon[];
  const events = (eventsRaw ?? []) as Array<Pick<Event, "id" | "title" | "status">>;

  return (
    <AdminShell
      staff={staff}
      title="Kupon Diskon & Tarif Pelajar"
      subtitle="Buat kode kupon agar pelajar, mahasiswa, atau komunitas mendapat harga khusus saat memesan tiket."
    >
      <CouponsManagerClient initialCoupons={coupons} events={events} />
    </AdminShell>
  );
}

export default function AdminCouponsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-canvas text-text-muted flex items-center justify-center text-sm">
          Memuat manajemen kupon harga...
        </div>
      }
    >
      <AdminCouponsContent />
    </Suspense>
  );
}
