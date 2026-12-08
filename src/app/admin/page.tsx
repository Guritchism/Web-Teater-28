import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin-guard";
import { getAdminDashboardData } from "@/lib/queries/admin";
import { formatDateTimeWib, formatRupiah } from "@/lib/utils/format";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata: Metadata = {
  title: "Ringkasan Operasional · Panel Panitia",
  robots: {
    index: false,
    follow: false,
  },
};

async function DashboardContent() {
  await connection();
  const [staff, data] = await Promise.all([
    requireAdmin(),
    getAdminDashboardData(),
  ]);

  const { metrics, activeSessions, recentWaitingBookings, integrationStatus } =
    data;

  const totalTicketsIssued =
    metrics.publicTicketsSold +
    metrics.otsTicketsSold +
    metrics.partnerTicketsAllocated +
    metrics.invitationTicketsCount;

  const totalRemainingAllSessions = activeSessions.reduce(
    (sum, s) => sum + s.remainingQuota,
    0
  );

  const isDriveReady = Boolean(
    integrationStatus.hasDriveApiKey && integrationStatus.driveRootFolderId
  );
  const isYoutubeReady = Boolean(
    integrationStatus.hasYoutubeApiKey &&
      integrationStatus.youtubePlaylistCount > 0
  );

  return (
    <AdminShell
      staff={staff}
      title="Ringkasan Operasional"
      subtitle="Antrean verifikasi transfer, sisa kursi pertunjukan aktif, dan rekap penjualan panitia."
      pendingReviewCount={metrics.waitingVerificationCount}
    >
      <section
        className={`border p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 ${
          metrics.waitingVerificationCount > 0
            ? "border-accent-gold bg-surface-alt"
            : "border-border-subtle bg-surface-alt"
        }`}
      >
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-accent-gold">
            {metrics.waitingVerificationCount > 0
              ? "Perlu dicek sekarang"
              : "Antrean verifikasi transfer"}
          </p>
          <p className="text-base md:text-lg text-text-primary">
            {metrics.waitingVerificationCount > 0 ? (
              <>
                Ada{" "}
                <strong className="numeric-tabular font-semibold text-accent-gold">
                  {metrics.waitingVerificationCount} pesanan
                </strong>{" "}
                sudah mengirim bukti transfer dan menunggu persetujuan.
              </>
            ) : (
              "Tidak ada bukti transfer yang tertunda."
            )}
          </p>
          {metrics.pendingPaymentCount > 0 ? (
            <p className="numeric-tabular text-xs text-text-secondary">
              {metrics.pendingPaymentCount} pesanan lain masih menunggu pembeli
              melakukan transfer.
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link href="/admin/orders" className="btn-primary-action">
            {metrics.waitingVerificationCount > 0
              ? `Periksa ${metrics.waitingVerificationCount} transfer`
              : "Buka verifikasi & kasir"}
          </Link>
          <Link href="/admin/scanner" className="btn-editorial">
            Scan tiket masuk
          </Link>
        </div>
      </section>

      <dl className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border-subtle border border-border-subtle bg-surface-alt">
        <div className="p-5 space-y-1">
          <dt className="text-xs text-text-muted">Uang masuk lunas</dt>
          <dd className="numeric-tabular text-2xl font-medium text-text-primary">
            {formatRupiah(metrics.totalVerifiedRevenue)}
          </dd>
          <dd className="numeric-tabular text-xs text-text-secondary">
            Online &amp; tunai {formatRupiah(metrics.verifiedPublicOtsRevenue)} ·
            Sekolah {formatRupiah(metrics.verifiedPartnerRevenue)}
          </dd>
        </div>

        <div className="p-5 space-y-1">
          <dt className="text-xs text-text-muted">Tiket terbit</dt>
          <dd className="numeric-tabular text-2xl font-medium text-text-primary">
            {totalTicketsIssued} tiket
          </dd>
          <dd className="numeric-tabular text-xs text-text-secondary">
            Online {metrics.publicTicketsSold} · Tunai {metrics.otsTicketsSold} ·
            Sekolah {metrics.partnerTicketsAllocated} · Undangan{" "}
            {metrics.invitationTicketsCount}
          </dd>
        </div>

        <div className="p-5 space-y-1">
          <dt className="text-xs text-text-muted">Kehadiran &amp; sisa kuota</dt>
          <dd className="numeric-tabular text-2xl font-medium text-text-primary">
            {metrics.totalCheckedInCount} masuk{" "}
            <span className="text-sm font-normal text-accent-gold">
              · {totalRemainingAllSessions} sisa kursi
            </span>
          </dd>
          <dd className="numeric-tabular text-xs text-text-secondary">
            Dari {activeSessions.length} sesi pertunjukan aktif
          </dd>
        </div>
      </dl>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          <section className="border border-border-subtle bg-surface-alt p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-subtle pb-4">
              <div className="space-y-1">
                <h2 className="font-display font-medium text-2xl text-text-primary">
                  Sisa Tiket per Jadwal Aktif
                </h2>
                <p className="text-xs text-text-secondary">
                  Pementasan yang sedang dibuka penjualannya untuk umum.
                </p>
              </div>

              <Link
                href="/admin/events"
                className="min-h-[44px] inline-flex items-center text-sm font-medium text-text-secondary hover:text-accent-red-text transition-colors"
              >
                Kelola acara &amp; kuota
              </Link>
            </div>

            {activeSessions.length === 0 ? (
              <div className="py-2 space-y-3">
                <p className="text-sm text-text-secondary">
                  Belum ada pementasan yang dibuka untuk umum. Buat acara baru
                  di menu Acara &amp; Jadwal saat loket siap dibuka.
                </p>
                <Link href="/admin/events" className="btn-editorial">
                  Buat acara baru
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs text-text-muted">
                      <th className="py-2.5 pr-4 font-medium">Acara &amp; Sesi</th>
                      <th className="py-2.5 pr-4 font-medium">Jadwal</th>
                      <th className="py-2.5 pr-4 font-medium">Kuota</th>
                      <th className="py-2.5 pr-4 font-medium">
                        Terjual / Proses / Sekolah
                      </th>
                      <th className="py-2.5 font-medium text-right">Sisa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {activeSessions.map((sess) => (
                      <tr key={sess.sessionId}>
                        <td className="py-3.5 pr-4">
                          <p className="font-medium text-text-primary">
                            {sess.eventTitle}
                          </p>
                          <p className="text-xs text-text-secondary">
                            {sess.sessionName}
                          </p>
                        </td>
                        <td className="numeric-tabular py-3.5 pr-4 text-xs text-text-secondary">
                          {formatDateTimeWib(sess.sessionDatetime)}
                        </td>
                        <td className="numeric-tabular py-3.5 pr-4 text-text-primary">
                          {sess.totalQuota}
                        </td>
                        <td className="numeric-tabular py-3.5 pr-4 text-xs text-text-secondary">
                          {sess.soldCount} terjual · {sess.reservedCount} proses ·{" "}
                          {sess.partnerCount} sekolah
                        </td>
                        <td className="numeric-tabular py-3.5 text-right font-medium text-accent-gold">
                          {sess.remainingQuota}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="border border-border-subtle bg-surface-alt p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h2 className="font-display font-medium text-xl text-text-primary">
                Bukti Transfer Menunggu Cek
              </h2>
              <Link
                href="/admin/orders"
                className="min-h-[44px] inline-flex items-center text-sm font-medium text-text-secondary hover:text-accent-red-text transition-colors"
              >
                Buka semua pesanan
              </Link>
            </div>

            {recentWaitingBookings.length === 0 ? (
              <p className="text-sm text-text-secondary py-2">
                Tidak ada bukti transfer yang menunggu verifikasi.
              </p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {recentWaitingBookings.map((item) => (
                  <li
                    key={item.id}
                    className="py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-medium text-text-primary truncate">
                        <span className="numeric-tabular text-accent-gold mr-2">
                          {item.booking_code}
                        </span>
                        {item.customer_name}
                      </p>
                      <p className="text-xs text-text-secondary truncate">
                        {item.event_title} · {item.session_name} ·{" "}
                        <span className="numeric-tabular">
                          {item.quantity} tiket
                        </span>
                      </p>
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      <p className="numeric-tabular text-sm font-medium text-text-primary">
                        {formatRupiah(item.total_amount)}
                      </p>
                      <Link
                        href="/admin/orders"
                        className="inline-flex items-center min-h-[36px] text-xs font-medium text-accent-gold hover:text-accent-red-text transition-colors"
                      >
                        Periksa bukti
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="lg:col-span-4 border border-border-subtle bg-surface-alt p-5 sm:p-6 space-y-5">
          <div className="border-b border-border-subtle pb-3">
            <h2 className="font-display font-medium text-xl text-text-primary">
              Pintasan &amp; Integrasi
            </h2>
          </div>

          <ul className="divide-y divide-border-subtle text-sm">
            <li>
              <Link
                href="/admin/coupons"
                className="min-h-[44px] py-2.5 flex items-center justify-between text-text-primary hover:text-accent-red-text transition-colors"
              >
                <span>Kupon &amp; tarif pelajar</span>
                <span className="text-xs text-text-muted">Atur</span>
              </Link>
            </li>
            <li>
              <Link
                href="/admin/partners"
                className="min-h-[44px] py-2.5 flex items-center justify-between text-text-primary hover:text-accent-red-text transition-colors"
              >
                <span>Rombongan sekolah (Master QR)</span>
                <span className="text-xs text-text-muted">Atur</span>
              </Link>
            </li>
            <li>
              <Link
                href="/admin/content"
                className="min-h-[44px] py-2.5 flex items-center justify-between text-text-primary hover:text-accent-red-text transition-colors"
              >
                <span>Kepengurusan, visi-misi &amp; karya</span>
                <span className="text-xs text-text-muted">Kelola</span>
              </Link>
            </li>
            <li>
              <Link
                href="/admin/settings"
                className="min-h-[44px] py-2.5 flex items-center justify-between text-text-primary hover:text-accent-red-text transition-colors"
              >
                <span>Rekening transfer, QRIS &amp; petugas</span>
                <span className="text-xs text-text-muted">Ubah</span>
              </Link>
            </li>
            <li>
              <Link
                href="/admin/export"
                className="min-h-[44px] py-2.5 flex items-center justify-between text-text-primary hover:text-accent-red-text transition-colors"
              >
                <span>Ekspor laporan Excel</span>
                <span className="text-xs text-text-muted">Unduh</span>
              </Link>
            </li>
          </ul>

          <div className="pt-3 border-t border-border-subtle space-y-2 text-xs text-text-secondary">
            <div className="flex items-center justify-between">
              <span>Bank Naskah (Drive)</span>
              <span
                className={
                  isDriveReady ? "text-status-valid font-medium" : "text-status-warn font-medium"
                }
              >
                {isDriveReady ? "Terhubung" : "Belum diatur"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Playlist YouTube</span>
              <span
                className={
                  isYoutubeReady ? "text-status-valid font-medium" : "text-status-warn font-medium"
                }
              >
                {isYoutubeReady ? "Terhubung" : "Belum diatur"}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </AdminShell>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-canvas text-text-muted flex items-center justify-center text-sm">
          Memuat Ringkasan Operasional...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
