import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/admin-guard";
import { getExportReportData } from "@/lib/queries/export";

function forceStringColumns(
  sheet: XLSX.WorkSheet,
  totalRows: number,
  columnIndices: number[]
) {
  for (let row = 1; row < totalRows; row += 1) {
    for (const col of columnIndices) {
      const addr = XLSX.utils.encode_cell({ r: row, c: col });
      const cell = sheet[addr];
      if (!cell) continue;
      cell.t = "s";
      cell.v = String(cell.v ?? "");
      cell.z = "@";
    }
  }
}

function forceNumberColumns(
  sheet: XLSX.WorkSheet,
  totalRows: number,
  columnIndices: number[],
  numFmt = "#,##0"
) {
  for (let row = 1; row < totalRows; row += 1) {
    for (const col of columnIndices) {
      const addr = XLSX.utils.encode_cell({ r: row, c: col });
      const cell = sheet[addr];
      if (!cell) continue;
      const numeric = Number(cell.v);
      if (Number.isFinite(numeric)) {
        cell.t = "n";
        cell.v = numeric;
        cell.z = numFmt;
      }
    }
  }
}

export async function GET(request: NextRequest) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  try {
    const eventIdParam = request.nextUrl.searchParams.get("eventId")?.trim() || "";
    const sessionIdParam = request.nextUrl.searchParams.get("sessionId")?.trim() || "";

    if (eventIdParam && !z.uuid().safeParse(eventIdParam).success) {
      return NextResponse.json(
        { ok: false, error: "Parameter eventId tidak valid." },
        { status: 400 }
      );
    }

    if (sessionIdParam && !z.uuid().safeParse(sessionIdParam).success) {
      return NextResponse.json(
        { ok: false, error: "Parameter sessionId tidak valid." },
        { status: 400 }
      );
    }

    const report = await getExportReportData({
      eventId: eventIdParam || undefined,
      sessionId: sessionIdParam || undefined,
    });

    const workbook = XLSX.utils.book_new();

    // 1. Sheet: Transaksi Publik & OTS
    const s1Headers = [
      "No",
      "Kode Booking",
      "Jalur",
      "Sesi",
      "Waktu Pesan",
      "Nama Pemesan",
      "No. WhatsApp",
      "Email",
      "Instansi",
      "Kategori",
      "Jumlah",
      "Kode Unik",
      "Total Nominal (Rp)",
      "Status",
      "Waktu Verifikasi",
    ];
    const s1Rows = report.sheet1.map((row) => [
      row.no,
      row.booking_code,
      row.channel_label,
      row.session_label,
      row.created_at_label,
      row.customer_name,
      row.customer_phone,
      row.customer_email,
      row.institution,
      row.tier_name,
      row.quantity,
      row.unique_code,
      row.total_amount,
      row.status_label,
      row.verified_at_label,
    ]);
    const ws1 = XLSX.utils.aoa_to_sheet([s1Headers, ...s1Rows]);
    forceStringColumns(ws1, s1Rows.length + 1, [6]); // No. WhatsApp
    forceNumberColumns(ws1, s1Rows.length + 1, [10, 11, 12], "#,##0");
    ws1["!cols"] = [
      { wch: 5 },
      { wch: 18 },
      { wch: 10 },
      { wch: 30 },
      { wch: 24 },
      { wch: 24 },
      { wch: 18 },
      { wch: 28 },
      { wch: 22 },
      { wch: 16 },
      { wch: 8 },
      { wch: 10 },
      { wch: 20 },
      { wch: 20 },
      { wch: 24 },
    ];
    XLSX.utils.book_append_sheet(workbook, ws1, "Transaksi Publik & OTS");

    // 2. Sheet: Kolektif Sekolah
    const s2Headers = [
      "No",
      "Kode Master QR",
      "Sesi",
      "Nama Sekolah/Mitra",
      "Nama PIC/Guru",
      "No. WhatsApp PIC",
      "Kategori",
      "Kuota Kesepakatan",
      "Sudah Masuk (Gate)",
      "Sisa Belum Masuk",
      "Nominal Kesepakatan (Rp)",
      "Status Pembayaran",
    ];
    const s2Rows = report.sheet2.map((row) => [
      row.no,
      row.partner_code,
      row.session_label,
      row.school_or_partner_name,
      row.pic_name,
      row.pic_phone,
      row.tier_name,
      row.ticket_quantity,
      row.checked_in_count,
      row.remaining_count,
      row.agreed_amount,
      row.payment_status_label,
    ]);
    const ws2 = XLSX.utils.aoa_to_sheet([s2Headers, ...s2Rows]);
    forceStringColumns(ws2, s2Rows.length + 1, [5]); // No. WhatsApp PIC
    forceNumberColumns(ws2, s2Rows.length + 1, [7, 8, 9, 10], "#,##0");
    ws2["!cols"] = [
      { wch: 5 },
      { wch: 20 },
      { wch: 30 },
      { wch: 28 },
      { wch: 22 },
      { wch: 18 },
      { wch: 16 },
      { wch: 18 },
      { wch: 20 },
      { wch: 18 },
      { wch: 24 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(workbook, ws2, "Kolektif Sekolah");

    // 3. Sheet: Daftar Penonton & Gate
    const s3Headers = [
      "No",
      "Kode Tiket",
      "Sesi",
      "Sumber",
      "Nama Pemegang",
      "Instansi",
      "Kategori",
      "Status Kehadiran",
      "Waktu Check-In",
    ];
    const s3Rows = report.sheet3.map((row) => [
      row.no,
      row.ticket_code,
      row.session_label,
      row.source_label,
      row.holder_name,
      row.holder_institution,
      row.tier_name,
      row.attendance_label,
      row.checked_in_at_label,
    ]);
    const ws3 = XLSX.utils.aoa_to_sheet([s3Headers, ...s3Rows]);
    ws3["!cols"] = [
      { wch: 5 },
      { wch: 20 },
      { wch: 30 },
      { wch: 12 },
      { wch: 24 },
      { wch: 24 },
      { wch: 16 },
      { wch: 18 },
      { wch: 24 },
    ];
    XLSX.utils.book_append_sheet(workbook, ws3, "Daftar Penonton & Gate");

    // 4. Sheet: Ringkasan Kuota & Keuangan
    const s4Headers = [
      "Pementasan",
      "Sesi",
      "Kategori",
      "Total Kuota",
      "Tertahan (Pending)",
      "Terjual Publik",
      "Terjual OTS",
      "Alokasi Sekolah",
      "Undangan",
      "Sisa Kuota",
      "Total Dana Publik & OTS",
      "Total Dana Sekolah (Lunas)",
      "Grand Total Pemasukan",
    ];
    const s4Rows = report.sheet4.map((row) => [
      row.event_title,
      row.session_label,
      row.tier_name,
      row.total_quota,
      row.reserved_pending,
      row.sold_public,
      row.sold_ots,
      row.partner_allocated,
      row.invitations,
      row.remaining_quota,
      row.revenue_public_ots,
      row.revenue_partner_paid,
      row.grand_total_revenue,
    ]);
    s4Rows.push([
      "TOTAL KESELURUHAN",
      "",
      "",
      report.sheet4Totals.total_quota,
      report.sheet4Totals.reserved_pending,
      report.sheet4Totals.sold_public,
      report.sheet4Totals.sold_ots,
      report.sheet4Totals.partner_allocated,
      report.sheet4Totals.invitations,
      report.sheet4Totals.remaining_quota,
      report.sheet4Totals.revenue_public_ots,
      report.sheet4Totals.revenue_partner_paid,
      report.sheet4Totals.grand_total_revenue,
    ]);
    const ws4 = XLSX.utils.aoa_to_sheet([s4Headers, ...s4Rows]);
    forceNumberColumns(
      ws4,
      s4Rows.length + 1,
      [3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      "#,##0"
    );
    ws4["!cols"] = [
      { wch: 28 },
      { wch: 22 },
      { wch: 16 },
      { wch: 12 },
      { wch: 18 },
      { wch: 14 },
      { wch: 12 },
      { wch: 16 },
      { wch: 12 },
      { wch: 12 },
      { wch: 24 },
      { wch: 26 },
      { wch: 24 },
    ];
    XLSX.utils.book_append_sheet(workbook, ws4, "Ringkasan Kuota & Keuangan");

    const rawBuffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    }) as Buffer;

    const wibDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    const filename = `Laporan-Tiket-Teater28-${wibDate}.xlsx`;

    return new NextResponse(new Uint8Array(rawBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/admin/export error:", err);
    return NextResponse.json(
      { ok: false, error: "Gagal membuat file laporan Excel (.xlsx)." },
      { status: 500 }
    );
  }
}
