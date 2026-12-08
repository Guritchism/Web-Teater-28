import { NextResponse } from "next/server";
import { z } from "zod";

import { requireGateStaffApi } from "@/lib/auth/admin-guard";
import { inspectScannerCode } from "@/lib/queries/scanner";

const inspectSchema = z.object({
  session_id: z.uuid("ID sesi tidak valid."),
  code: z.string().trim().min(1, "Kode tiket atau QR wajib diisi.").max(80),
});

export async function POST(request: Request) {
  const guard = await requireGateStaffApi();
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();
    const parsed = inspectSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: "Data inspeksi tidak valid.",
          issues: z.flattenError(parsed.error),
        },
        { status: 400 }
      );
    }

    const inspection = await inspectScannerCode(
      parsed.data.session_id,
      parsed.data.code
    );

    return NextResponse.json(
      { ok: true, inspection },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("POST /api/admin/scanner/inspect error:", err);
    return NextResponse.json(
      { ok: false, error: "Gagal memeriksa kode tiket/QR." },
      { status: 500 }
    );
  }
}
