"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import type { ExportReportDataset } from "@/lib/queries/export";
import { formatDateTimeWib, formatRupiah } from "@/lib/utils/format";

interface ExportManagerClientProps {
  data: ExportReportDataset;
}

type SheetTab = "sheet1" | "sheet2" | "sheet3" | "sheet4";

export function ExportManagerClient({ data }: ExportManagerClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<SheetTab>("sheet4");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const filteredSessionOptions = useMemo(() => {
    if (!data.filters.eventId) return data.sessions;
    return data.sessions.filter((s) => s.event_id === data.filters.eventId);
  }, [data.filters.eventId, data.sessions]);

  const applyFilter = (nextEventId: string, nextSessionId: string) => {
    const params = new URLSearchParams();
    if (nextEventId) params.set("eventId", nextEventId);
    if (nextSessionId) params.set("sessionId", nextSessionId);
    const qs = params.toString();
    router.push(qs ? `/admin/export?${qs}` : "/admin/export");
  };

  const handleDownloadXlsx = async () => {
    setDownloadError(null);
    setDownloading(true);
    try {
      const params = new URLSearchParams();
      if (data.filters.eventId) params.set("eventId", data.filters.eventId);
      if (data.filters.sessionId) params.set("sessionId", data.filters.sessionId);
      const url = params.toString()
        ? `/api/admin/export?${params.toString()}`
        : "/api/admin/export";

      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(errBody?.error ?? "Gagal mengunduh berkas Excel.");
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/i);
      const filename = match?.[1] ?? "Laporan-Tiket-Teater28.xlsx";

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : "Gagal mengekspor laporan."
      );
    } finally {
      setDownloading(false);
    }
  };

  const checkedInAudienceCount = useMemo(
    () =>
      data.sheet3.filter((row) => row.attendance_label === "SUDAH MASUK").length +
      data.sheet2.reduce((acc, row) => acc + row.checked_in_count, 0),
    [data.sheet2, data.sheet3]
  );

  const tabs: Array<{ id: SheetTab; label: string; count: number }> = [
    {
      id: "sheet4",
      label: "Ringkasan Keuangan",
      count: data.sheet4.length,
    },
    {
      id: "sheet1",
      label: "Transaksi Online & Tunai",
      count: data.sheet1.length,
    },
    {
      id: "sheet2",
      label: "Rombongan Sekolah",
      count: data.sheet2.length,
    },
    {
      id: "sheet3",
      label: "Daftar Kehadiran",
      count: data.sheet3.length,
    },
  ];

  const statusLabelId = (status: string) => {
    if (status === "published") return "Tayang";
    if (status === "closed") return "Selesai";
    return "Draf";
  };

  return (
    <div className="space-y-6">
      {/* Filter & Tombol Ekspor */}
      <section className="border border-[#20252B] bg-[#000000] p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-4">
            <label
              htmlFor="export-event-filter"
              className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A6A8AB]"
            >
              Filter Pementasan
            </label>
            <select
              id="export-event-filter"
              value={data.filters.eventId}
              onChange={(e) => applyFilter(e.target.value, "")}
              className="mt-2 w-full border border-[#20252B] bg-[#141414] px-3 py-2.5 text-sm text-[#FFFFFF] focus:border-[#E5A93B]"
            >
              <option value="">Semua Acara</option>
              {data.events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({statusLabelId(ev.status)})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-5">
            <label
              htmlFor="export-session-filter"
              className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A6A8AB]"
            >
              Filter Sesi Pertunjukan
            </label>
            <select
              id="export-session-filter"
              value={data.filters.sessionId}
              onChange={(e) => applyFilter(data.filters.eventId, e.target.value)}
              className="mt-2 w-full border border-[#20252B] bg-[#141414] px-3 py-2.5 text-sm text-[#FFFFFF] focus:border-[#E5A93B]"
            >
              <option value="">Semua Sesi</option>
              {filteredSessionOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.event_title} · {s.session_name} ({formatDateTimeWib(s.session_datetime)})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadXlsx()}
              className="w-full border border-[#FF1B12] bg-[#FF1B12] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#C8140D] disabled:opacity-50"
            >
              {downloading
                ? "Menyiapkan File Excel..."
                : "Unduh Laporan Excel (.xlsx)"}
            </button>
          </div>
        </div>

        {downloadError && (
          <div className="mt-4 border border-[#DC2626] bg-[#141414] px-4 py-3 text-xs text-[#F5F3EE]">
            {downloadError}
          </div>
        )}
      </section>

      {/* Ringkasan Angka Utama */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border border-[#20252B] bg-[#000000] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A6A8AB]">
            Total Kuota Tersedia
          </p>
          <p className="numeric-tabular mt-2 text-2xl font-bold text-[#FFFFFF]">
            {data.sheet4Totals.total_quota}
          </p>
          <p className="numeric-tabular mt-1 text-xs text-[#A6A8AB]">
            Sisa: {data.sheet4Totals.remaining_quota} · Pending:{" "}
            {data.sheet4Totals.reserved_pending}
          </p>
        </div>

        <div className="border border-[#20252B] bg-[#000000] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A6A8AB]">
            Total Transaksi &amp; Sekolah
          </p>
          <p className="numeric-tabular mt-2 text-2xl font-bold text-[#FFFFFF]">
            {data.sheet1.length} / {data.sheet2.length}
          </p>
          <p className="mt-1 text-xs text-[#A6A8AB]">
            Online &amp; Tunai / Rombongan Sekolah
          </p>
        </div>

        <div className="border border-[#20252B] bg-[#000000] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A6A8AB]">
            Penonton Sudah Masuk
          </p>
          <p className="numeric-tabular mt-2 text-2xl font-bold text-[#FFFFFF]">
            {checkedInAudienceCount}
          </p>
          <p className="numeric-tabular mt-1 text-xs text-[#A6A8AB]">
            Dari {data.sheet3.length} tiket satuan +{" "}
            {data.sheet4Totals.partner_allocated} rombongan
          </p>
        </div>

        <div className="border border-[#E5A93B] bg-[#000000] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E5A93B]">
            Total Pemasukan Lunas
          </p>
          <p className="numeric-tabular mt-2 text-2xl font-bold text-[#FFFFFF]">
            {formatRupiah(data.sheet4Totals.grand_total_revenue)}
          </p>
          <p className="numeric-tabular mt-1 text-xs text-[#A6A8AB]">
            Online &amp; Tunai: {formatRupiah(data.sheet4Totals.revenue_public_ots)}
          </p>
        </div>
      </section>

      {/* Tab Pratinjau 4 Worksheet */}
      <section className="border border-[#20252B] bg-[#000000]">
        <div className="flex flex-wrap border-b border-[#20252B]">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`border-r border-[#20252B] px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
                  active
                    ? "bg-[#141414] text-[#E5A93B]"
                    : "bg-[#000000] text-[#A6A8AB] hover:text-[#FFFFFF]"
                }`}
              >
                {tab.label}{" "}
                <span className="numeric-tabular ml-1 text-[11px] opacity-80">
                  ({tab.count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="overflow-x-auto">
          {activeTab === "sheet4" && (
            <table className="w-full min-w-[980px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#20252B] bg-[#02070E] text-[11px] uppercase tracking-[0.08em] text-[#A6A8AB]">
                  <th className="px-3 py-3">Acara</th>
                  <th className="px-3 py-3">Sesi</th>
                  <th className="px-3 py-3">Tarif</th>
                  <th className="px-3 py-3 text-right">Kuota</th>
                  <th className="px-3 py-3 text-right">Proses</th>
                  <th className="px-3 py-3 text-right">Online</th>
                  <th className="px-3 py-3 text-right">Tunai</th>
                  <th className="px-3 py-3 text-right">Sekolah</th>
                  <th className="px-3 py-3 text-right">Undangan</th>
                  <th className="px-3 py-3 text-right">Sisa</th>
                  <th className="px-3 py-3 text-right">Online &amp; Tunai</th>
                  <th className="px-3 py-3 text-right">Sekolah Lunas</th>
                  <th className="px-3 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#20252B]">
                {data.sheet4.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="px-4 py-8 text-center text-[#A6A8AB]">
                      Belum ada data kategori tiket pada filter ini.
                    </td>
                  </tr>
                ) : (
                  <>
                    {data.sheet4.map((row, idx) => (
                      <tr key={`${row.session_label}-${row.tier_name}-${idx}`}>
                        <td className="px-3 py-3 text-[#F5F3EE]">{row.event_title}</td>
                        <td className="px-3 py-3 text-[#A6A8AB]">{row.session_label}</td>
                        <td className="px-3 py-3 font-medium text-[#FFFFFF]">
                          {row.tier_name}
                        </td>
                        <td className="numeric-tabular px-3 py-3 text-right">
                          {row.total_quota}
                        </td>
                        <td className="numeric-tabular px-3 py-3 text-right text-[#E5A93B]">
                          {row.reserved_pending}
                        </td>
                        <td className="numeric-tabular px-3 py-3 text-right">
                          {row.sold_public}
                        </td>
                        <td className="numeric-tabular px-3 py-3 text-right">
                          {row.sold_ots}
                        </td>
                        <td className="numeric-tabular px-3 py-3 text-right">
                          {row.partner_allocated}
                        </td>
                        <td className="numeric-tabular px-3 py-3 text-right">
                          {row.invitations}
                        </td>
                        <td className="numeric-tabular px-3 py-3 text-right">
                          {row.remaining_quota}
                        </td>
                        <td className="numeric-tabular px-3 py-3 text-right">
                          {formatRupiah(row.revenue_public_ots)}
                        </td>
                        <td className="numeric-tabular px-3 py-3 text-right">
                          {formatRupiah(row.revenue_partner_paid)}
                        </td>
                        <td className="numeric-tabular px-3 py-3 text-right font-semibold text-[#FFFFFF]">
                          {formatRupiah(row.grand_total_revenue)}
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-[#E5A93B] bg-[#141414] font-bold text-[#FFFFFF]">
                      <td colSpan={3} className="px-3 py-3 uppercase tracking-[0.08em]">
                        TOTAL KESELURUHAN
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right">
                        {data.sheet4Totals.total_quota}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right text-[#E5A93B]">
                        {data.sheet4Totals.reserved_pending}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right">
                        {data.sheet4Totals.sold_public}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right">
                        {data.sheet4Totals.sold_ots}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right">
                        {data.sheet4Totals.partner_allocated}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right">
                        {data.sheet4Totals.invitations}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right">
                        {data.sheet4Totals.remaining_quota}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right">
                        {formatRupiah(data.sheet4Totals.revenue_public_ots)}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right">
                        {formatRupiah(data.sheet4Totals.revenue_partner_paid)}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right text-[#E5A93B]">
                        {formatRupiah(data.sheet4Totals.grand_total_revenue)}
                      </td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          )}

          {activeTab === "sheet1" && (
            <table className="w-full min-w-[980px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#20252B] bg-[#02070E] text-[11px] uppercase tracking-[0.08em] text-[#A6A8AB]">
                  <th className="px-3 py-3">No</th>
                  <th className="px-3 py-3">Kode Booking</th>
                  <th className="px-3 py-3">Jalur</th>
                  <th className="px-3 py-3">Sesi</th>
                  <th className="px-3 py-3">Pemesan</th>
                  <th className="px-3 py-3">No. WhatsApp</th>
                  <th className="px-3 py-3">Kategori</th>
                  <th className="px-3 py-3 text-right">Jml</th>
                  <th className="px-3 py-3 text-right">Nominal</th>
                  <th className="px-3 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#20252B]">
                {data.sheet1.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-[#A6A8AB]">
                      Belum ada transaksi publik maupun OTS pada filter ini.
                    </td>
                  </tr>
                ) : (
                  data.sheet1.map((row) => (
                    <tr key={row.booking_code}>
                      <td className="numeric-tabular px-3 py-3 text-[#A6A8AB]">
                        {row.no}
                      </td>
                      <td className="numeric-tabular px-3 py-3 font-semibold text-[#FFFFFF]">
                        {row.booking_code}
                      </td>
                      <td className="px-3 py-3 text-[#E5A93B]">{row.channel_label}</td>
                      <td className="px-3 py-3 text-[#A6A8AB]">{row.session_label}</td>
                      <td className="px-3 py-3 text-[#F5F3EE]">
                        {row.customer_name}
                        <span className="block text-[11px] text-[#A6A8AB]">
                          {row.customer_email}
                        </span>
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-[#F5F3EE]">
                        {row.customer_phone}
                      </td>
                      <td className="px-3 py-3">{row.tier_name}</td>
                      <td className="numeric-tabular px-3 py-3 text-right">
                        {row.quantity}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right font-semibold text-[#FFFFFF]">
                        {formatRupiah(row.total_amount)}
                      </td>
                      <td className="px-3 py-3">{row.status_label}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === "sheet2" && (
            <table className="w-full min-w-[900px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#20252B] bg-[#02070E] text-[11px] uppercase tracking-[0.08em] text-[#A6A8AB]">
                  <th className="px-3 py-3">No</th>
                  <th className="px-3 py-3">Kode Master QR</th>
                  <th className="px-3 py-3">Sesi</th>
                  <th className="px-3 py-3">Sekolah / Mitra</th>
                  <th className="px-3 py-3">PIC &amp; WA</th>
                  <th className="px-3 py-3">Kategori</th>
                  <th className="px-3 py-3 text-right">Kuota</th>
                  <th className="px-3 py-3 text-right">Masuk</th>
                  <th className="px-3 py-3 text-right">Sisa</th>
                  <th className="px-3 py-3 text-right">Nominal</th>
                  <th className="px-3 py-3">Pembayaran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#20252B]">
                {data.sheet2.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-8 text-center text-[#A6A8AB]">
                      Belum ada alokasi kolektif sekolah/mitra pada filter ini.
                    </td>
                  </tr>
                ) : (
                  data.sheet2.map((row) => (
                    <tr key={row.partner_code}>
                      <td className="numeric-tabular px-3 py-3 text-[#A6A8AB]">
                        {row.no}
                      </td>
                      <td className="numeric-tabular px-3 py-3 font-semibold text-[#FFFFFF]">
                        {row.partner_code}
                      </td>
                      <td className="px-3 py-3 text-[#A6A8AB]">{row.session_label}</td>
                      <td className="px-3 py-3 text-[#F5F3EE]">
                        {row.school_or_partner_name}
                      </td>
                      <td className="px-3 py-3">
                        {row.pic_name}
                        <span className="numeric-tabular block text-[11px] text-[#A6A8AB]">
                          {row.pic_phone}
                        </span>
                      </td>
                      <td className="px-3 py-3">{row.tier_name}</td>
                      <td className="numeric-tabular px-3 py-3 text-right">
                        {row.ticket_quantity}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right text-[#16A34A]">
                        {row.checked_in_count}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right text-[#E5A93B]">
                        {row.remaining_count}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-right">
                        {formatRupiah(row.agreed_amount)}
                      </td>
                      <td className="px-3 py-3 font-semibold">
                        {row.payment_status_label}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === "sheet3" && (
            <table className="w-full min-w-[900px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#20252B] bg-[#02070E] text-[11px] uppercase tracking-[0.08em] text-[#A6A8AB]">
                  <th className="px-3 py-3">No</th>
                  <th className="px-3 py-3">Kode Tiket</th>
                  <th className="px-3 py-3">Sesi</th>
                  <th className="px-3 py-3">Sumber</th>
                  <th className="px-3 py-3">Nama Pemegang</th>
                  <th className="px-3 py-3">Instansi</th>
                  <th className="px-3 py-3">Kategori</th>
                  <th className="px-3 py-3">Kehadiran</th>
                  <th className="px-3 py-3">Waktu Check-In</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#20252B]">
                {data.sheet3.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-[#A6A8AB]">
                      Belum ada tiket satuan terbit pada filter ini.
                    </td>
                  </tr>
                ) : (
                  data.sheet3.map((row) => (
                    <tr key={row.ticket_code}>
                      <td className="numeric-tabular px-3 py-3 text-[#A6A8AB]">
                        {row.no}
                      </td>
                      <td className="numeric-tabular px-3 py-3 font-semibold text-[#FFFFFF]">
                        {row.ticket_code}
                      </td>
                      <td className="px-3 py-3 text-[#A6A8AB]">{row.session_label}</td>
                      <td className="px-3 py-3 text-[#E5A93B]">{row.source_label}</td>
                      <td className="px-3 py-3 text-[#F5F3EE]">{row.holder_name}</td>
                      <td className="px-3 py-3 text-[#A6A8AB]">
                        {row.holder_institution}
                      </td>
                      <td className="px-3 py-3">{row.tier_name}</td>
                      <td
                        className={`px-3 py-3 font-semibold ${
                          row.attendance_label === "SUDAH MASUK"
                            ? "text-[#16A34A]"
                            : "text-[#A6A8AB]"
                        }`}
                      >
                        {row.attendance_label}
                      </td>
                      <td className="numeric-tabular px-3 py-3 text-[#A6A8AB]">
                        {row.checked_in_at_label}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
