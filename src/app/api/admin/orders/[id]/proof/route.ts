import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function GET(
  _request: Request,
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

  const admin = createAdminClient();
  const { data: booking, error } = await admin
    .from("bookings")
    .select("id, booking_code, payment_proof_path")
    .eq("id", id)
    .maybeSingle();

  if (error || !booking) {
    return NextResponse.json(
      { ok: false, error: "Pesanan tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (!booking.payment_proof_path) {
    return NextResponse.json(
      { ok: false, error: "Pemesan belum mengunggah bukti pembayaran." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const { data: signedData, error: signError } = await admin.storage
    .from("payment-proofs")
    .createSignedUrl(booking.payment_proof_path, 300);

  if (signError || !signedData?.signedUrl) {
    return NextResponse.json(
      { ok: false, error: "Gagal membuat tautan pratinjau bukti pembayaran." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      booking_code: booking.booking_code,
      signed_url: signedData.signedUrl,
      expires_in: 300,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
