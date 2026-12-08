import { NextResponse } from "next/server";
import * as z from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  normalizeAttendeeNames,
  publicCheckoutSchema,
} from "@/lib/validations/ticketing";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

function mapRpcCheckoutError(message: string): { status: number; error: string } {
  if (message.includes("INSUFFICIENT_QUOTA")) {
    const clean = message.replace(/^.*INSUFFICIENT_QUOTA:\s*/i, "");
    return { status: 409, error: clean || "Sisa kuota tiket tidak mencukupi." };
  }
  if (message.includes("TIER_CLOSED")) {
    return { status: 409, error: "Kategori tiket yang dipilih sedang ditutup." };
  }
  if (message.includes("EVENT_CLOSED")) {
    return {
      status: 409,
      error: "Pementasan atau sesi ini tidak sedang membuka penjualan tiket.",
    };
  }
  if (message.includes("SESSION_MISMATCH")) {
    return {
      status: 400,
      error: "Kategori tiket tidak sesuai dengan sesi pertunjukan yang dipilih.",
    };
  }
  if (message.includes("TIER_NOT_FOUND")) {
    return { status: 404, error: "Kategori tiket tidak ditemukan." };
  }
  if (message.includes("UNIQUE_CODE_EXHAUSTED")) {
    return {
      status: 503,
      error: "Antrean kode unik transfer sedang penuh. Silakan coba beberapa saat lagi.",
    };
  }
  if (message.includes("INVALID_QUANTITY")) {
    return { status: 400, error: "Jumlah pembelian harus antara 1 sampai 5 tiket." };
  }
  if (message.includes("COUPON_NOT_FOUND")) {
    return { status: 404, error: "Kode kupon tidak ditemukan." };
  }
  if (message.includes("COUPON_INACTIVE")) {
    return { status: 409, error: "Kode kupon sudah tidak aktif." };
  }
  if (message.includes("COUPON_EXPIRED")) {
    return { status: 409, error: "Masa berlaku kupon telah berakhir." };
  }
  if (message.includes("COUPON_EVENT_MISMATCH")) {
    return { status: 400, error: "Kupon tidak berlaku untuk pementasan ini." };
  }
  if (message.includes("COUPON_EXHAUSTED")) {
    return { status: 409, error: "Sisa kuota penggunaan kupon tidak mencukupi." };
  }
  if (message.includes("INVALID_CUSTOMER")) {
    return {
      status: 400,
      error: "Nama lengkap, nomor WhatsApp, dan email aktif wajib diisi.",
    };
  }

  return {
    status: 500,
    error: "Terjadi kesalahan saat memproses pesanan. Silakan coba lagi.",
  };
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format permintaan JSON tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = publicCheckoutSchema.safeParse(body);
  if (!parsed.success) {
    const flattened = z.flattenError(parsed.error);
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Data pemesanan belum lengkap atau tidak valid.";
    return NextResponse.json(
      {
        ok: false,
        error: firstIssue,
        fieldErrors: flattened.fieldErrors,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Konfigurasi layanan tiketing belum siap." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const data = parsed.data;
  const attendeeNames = normalizeAttendeeNames(
    data.attendee_names,
    data.quantity,
    data.customer_name
  );

  try {
    await admin.rpc("expire_pending_bookings");
  } catch {
    // Best-effort lazy expiration; RPC create_public_booking juga menjalankannya secara atomik
  }

  const { data: bookingResult, error: rpcError } = await admin.rpc(
    "create_public_booking",
    {
      p_session_id: data.session_id,
      p_tier_id: data.tier_id,
      p_quantity: data.quantity,
      p_customer_name: data.customer_name,
      p_customer_phone: data.customer_phone,
      p_customer_email: data.customer_email,
      p_institution: data.institution,
      p_attendee_names: attendeeNames,
      p_coupon_code: data.coupon_code || null,
    }
  );

  if (rpcError || !bookingResult) {
    const mapped = mapRpcCheckoutError(rpcError?.message ?? "");
    return NextResponse.json(
      { ok: false, error: mapped.error },
      { status: mapped.status, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      booking: bookingResult,
      redirect_url: `/booking/${bookingResult.access_token}`,
    },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
