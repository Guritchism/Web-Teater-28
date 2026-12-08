import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { rejectCancelOrderSchema } from "@/lib/validations/admin";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json(
      { ok: false, error: "ID pesanan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format permintaan JSON tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = rejectCancelOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Alasan wajib diisi.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data: rpcResult, error: rpcError } = await admin.rpc(
    "reject_or_cancel_booking",
    {
      p_booking_id: id,
      p_action: parsed.data.action,
      p_reason: parsed.data.reason,
    }
  );

  if (rpcError || !rpcResult) {
    const msg = rpcError?.message ?? "";
    return NextResponse.json(
      {
        ok: false,
        error: msg.includes("INVALID_STATUS")
          ? "Status pesanan saat ini tidak dapat diubah lagi."
          : msg.includes("BOOKING_NOT_FOUND")
            ? "Pesanan tidak ditemukan."
            : `Gagal memproses aksi: ${msg}`,
      },
      { status: msg.includes("NOT_FOUND") ? 404 : 409, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, result: rpcResult },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
