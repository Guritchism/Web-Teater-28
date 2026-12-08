import { NextResponse } from "next/server";
import * as z from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateCouponSchema } from "@/lib/validations/ticketing";
import type { TicketCoupon } from "@/types/database";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

function computeCouponUnitPrice(
  originalPrice: number,
  coupon: Pick<TicketCoupon, "discount_type" | "discount_value">
): number {
  if (coupon.discount_type === "fixed_price") {
    return Math.min(originalPrice, Math.max(0, coupon.discount_value));
  }
  if (coupon.discount_type === "amount_off") {
    return Math.max(0, originalPrice - coupon.discount_value);
  }
  const pct = Math.min(100, Math.max(0, coupon.discount_value));
  return Math.max(0, Math.round((originalPrice * (100 - pct)) / 100));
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

  const parsed = validateCouponSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Kode kupon tidak valid.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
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

  const { session_id, tier_id, quantity, coupon_code } = parsed.data;

  const { data: tierRaw, error: tierError } = await admin
    .from("ticket_tiers")
    .select(
      `
      id,
      session_id,
      price,
      is_open,
      event_sessions (
        id,
        event_id,
        is_active
      )
    `
    )
    .eq("id", tier_id)
    .maybeSingle();

  if (tierError || !tierRaw) {
    return NextResponse.json(
      { ok: false, error: "Tiket sesi tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const tier = tierRaw as unknown as {
    id: string;
    session_id: string;
    price: number;
    is_open: boolean;
    event_sessions: { id: string; event_id: string; is_active: boolean } | null;
  };

  if (tier.session_id !== session_id || !tier.event_sessions) {
    return NextResponse.json(
      { ok: false, error: "Sesi pertunjukan tidak cocok." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { data: coupon, error: couponError } = await admin
    .from("ticket_coupons")
    .select("*")
    .ilike("code", coupon_code)
    .maybeSingle();

  if (couponError || !coupon) {
    return NextResponse.json(
      { ok: false, error: "Kode kupon tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (!coupon.is_active) {
    return NextResponse.json(
      { ok: false, error: "Kode kupon sedang tidak aktif." },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
    return NextResponse.json(
      { ok: false, error: "Masa berlaku kupon sudah berakhir." },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  if (coupon.event_id && coupon.event_id !== tier.event_sessions.event_id) {
    return NextResponse.json(
      { ok: false, error: "Kupon ini tidak berlaku untuk pementasan ini." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (
    coupon.max_uses !== null &&
    coupon.used_count + quantity > coupon.max_uses
  ) {
    const remainingUses = Math.max(0, coupon.max_uses - coupon.used_count);
    return NextResponse.json(
      {
        ok: false,
        error:
          remainingUses > 0
            ? `Sisa kuota kupon hanya untuk ${remainingUses} tiket lagi.`
            : "Kuota penggunaan kupon sudah habis.",
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const finalUnitPrice = computeCouponUnitPrice(tier.price, coupon);
  const discountPerTicket = Math.max(0, tier.price - finalUnitPrice);
  const totalDiscount = discountPerTicket * quantity;
  const finalSubtotal = finalUnitPrice * quantity;

  return NextResponse.json(
    {
      ok: true,
      coupon: {
        code: coupon.code.trim().toUpperCase(),
        label: coupon.label,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
        original_unit_price: tier.price,
        final_unit_price: finalUnitPrice,
        discount_per_ticket: discountPerTicket,
        total_discount: totalDiscount,
        final_subtotal: finalSubtotal,
      },
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
