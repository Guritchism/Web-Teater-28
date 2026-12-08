import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin-guard";
import { getAdminInvitationsData } from "@/lib/queries/admin";
import { AdminShell } from "@/components/admin/AdminShell";
import { InvitationsManagerClient } from "@/components/admin/InvitationsManagerClient";

export const metadata: Metadata = {
  title: "Tamu Undangan · Panel Admin",
  robots: {
    index: false,
    follow: false,
  },
};

async function AdminInvitationsContent() {
  await connection();
  const [staff, data] = await Promise.all([
    requireAdmin(),
    getAdminInvitationsData(),
  ]);

  return (
    <AdminShell
      staff={staff}
      title="Tiket Tamu Undangan & VIP Kehormatan"
      subtitle="Terbitkan kartu e-tiket kehormatan (Rp 0) untuk dosen, delegasi UKM, media partner, dan tamu undangan."
    >
      <InvitationsManagerClient initialData={data} />
    </AdminShell>
  );
}

export default function AdminInvitationsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-canvas text-text-muted flex items-center justify-center text-sm">
          Memuat daftar tamu undangan...
        </div>
      }
    >
      <AdminInvitationsContent />
    </Suspense>
  );
}
