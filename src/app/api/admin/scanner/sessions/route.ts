import { NextResponse } from "next/server";

import { requireGateStaffApi } from "@/lib/auth/admin-guard";
import { getScannerSessionsData } from "@/lib/queries/scanner";

export async function GET() {
  const guard = await requireGateStaffApi();
  if (!guard.ok) return guard.response;

  try {
    const sessions = await getScannerSessionsData();
    return NextResponse.json(
      { ok: true, sessions },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("GET /api/admin/scanner/sessions error:", err);
    return NextResponse.json(
      { ok: false, error: "Gagal memuat daftar sesi gate scanner." },
      { status: 500 }
    );
  }
}
