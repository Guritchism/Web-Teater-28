import { NextResponse } from "next/server";
import { z } from "zod";

import { requireGateStaffApi } from "@/lib/auth/admin-guard";
import { inspectScannerCode } from "@/lib/queries/scanner";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  AtomicCheckinPartnerResult,
  AtomicCheckinTicketResult,
} from "@/types/database";

const checkinSchema = z.object({
  session_id: z.uuid("ID sesi tidak valid."),
  code: z.string().trim().min(1, "Kode tiket atau Master QR wajib diisi.").max(80),
  mode: z.enum(["group", "single"]).default("single"),
  quantity_entered: z.number().int().min(1).max(500).optional(),
});

export async function POST(request: Request) {
  const guard = await requireGateStaffApi();
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();
    const parsed = checkinSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: "Data check-in tidak valid.",
          issues: z.flattenError(parsed.error),
        },
        { status: 400 }
      );
    }

    const { session_id, code, mode, quantity_entered } = parsed.data;
    const normalizedCode = code.trim().toUpperCase();

    const inspection = await inspectScannerCode(session_id, normalizedCode);
    const admin = createAdminClient();

    if (inspection.kind === "partner") {
      const qtyToEnter = mode === "single" ? 1 : (quantity_entered ?? 1);

      const { data: rpcRaw, error: rpcError } = await admin.rpc(
        "atomic_checkin_partner",
        {
          p_partner_code: normalizedCode,
          p_session_id: session_id,
          p_quantity_entered: qtyToEnter,
          p_scanned_by: guard.staff.id,
        }
      );

      if (rpcError) {
        console.error("atomic_checkin_partner error:", rpcError);
        return NextResponse.json(
          { ok: false, error: "Gagal memproses check-in kolektif." },
          { status: 500 }
        );
      }

      const rpc = rpcRaw as unknown as AtomicCheckinPartnerResult;

      return NextResponse.json(
        {
          ok: rpc.ok,
          kind: "partner" as const,
          code: normalizedCode,
          indicator: rpc.indicator,
          message: rpc.message,
          payment_warning: Boolean(rpc.payment_warning),
          quantity_entered: rpc.quantity_entered ?? qtyToEnter,
          partner: rpc.partner ?? inspection.partner_allocation ?? null,
          checked_in_at: new Date().toISOString(),
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // Jika tiket satuan atau tidak dikenal, teruskan ke atomic_checkin_ticket
    const { data: rpcRaw, error: rpcError } = await admin.rpc(
      "atomic_checkin_ticket",
      {
        p_ticket_code: normalizedCode,
        p_session_id: session_id,
        p_scanned_by: guard.staff.id,
      }
    );

    if (rpcError) {
      console.error("atomic_checkin_ticket error:", rpcError);
      return NextResponse.json(
        { ok: false, error: "Gagal memproses check-in tiket." },
        { status: 500 }
      );
    }

    const rpc = rpcRaw as unknown as AtomicCheckinTicketResult;

    return NextResponse.json(
      {
        ok: rpc.ok,
        kind: inspection.kind === "single" ? ("single" as const) : ("unknown" as const),
        code: normalizedCode,
        indicator: rpc.indicator,
        message: rpc.message,
        ticket: rpc.ticket ?? inspection.single_ticket ?? null,
        checked_in_at: rpc.checked_in_at ?? new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("POST /api/admin/scanner/checkin error:", err);
    return NextResponse.json(
      { ok: false, error: "Terjadi kesalahan saat memproses check-in." },
      { status: 500 }
    );
  }
}
