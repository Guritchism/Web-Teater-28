import crypto from "node:crypto";
import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { otsSaleSchema } from "@/lib/validations/admin";
import { normalizeAttendeeNames } from "@/lib/validations/ticketing";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

function generateShortHex(len: number): string {
  return crypto.randomBytes(Math.ceil(len / 2)).toString("hex").toUpperCase().slice(0, len);
}

export async function POST(request: Request) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format permintaan JSON tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = otsSaleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data penjualan OTS tidak valid.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  try {
    await admin.rpc("expire_pending_bookings");
  } catch {
    // Best-effort lazy expiration
  }

  const data = parsed.data;

  const { data: tier, error: tierError } = await admin
    .from("ticket_tiers")
    .select(
      "id, session_id, name, price, quota, reserved_count, sold_count, partner_count, is_open, event_sessions ( event_id )"
    )
    .eq("id", data.tier_id)
    .maybeSingle();

  if (tierError || !tier) {
    return NextResponse.json(
      { ok: false, error: "Tarif tiket sesi tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (tier.session_id !== data.session_id) {
    return NextResponse.json(
      { ok: false, error: "Tarif tiket tidak sesuai dengan sesi yang dipilih." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!tier.is_open) {
    return NextResponse.json(
      { ok: false, error: "Penjualan tiket untuk sesi ini sedang ditutup." },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const remaining =
    tier.quota - (tier.reserved_count + tier.sold_count + tier.partner_count);
  if (remaining < data.quantity) {
    return NextResponse.json(
      {
        ok: false,
        error: `Sisa kuota sesi ini hanya ${Math.max(0, remaining)} tiket.`,
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  // Hitung kupon opsional (misal: tarif pelajar tunai di lokasi)
  let unitPrice = tier.price;
  let couponId: string | null = null;
  let couponCode: string | null = null;
  let couponLabel: string | null = null;
  let couponUsedCountPrev = 0;

  if (data.coupon_code) {
    const { data: coupon } = await admin
      .from("ticket_coupons")
      .select("*")
      .ilike("code", data.coupon_code)
      .maybeSingle();

    const sessionEventId =
      (tier.event_sessions as unknown as { event_id?: string } | null)
        ?.event_id ?? null;

    if (!coupon || !coupon.is_active) {
      return NextResponse.json(
        { ok: false, error: "Kode kupon tidak ditemukan atau sudah nonaktif." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    if (coupon.event_id && sessionEventId && coupon.event_id !== sessionEventId) {
      return NextResponse.json(
        { ok: false, error: "Kupon ini tidak berlaku untuk pementasan tersebut." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { ok: false, error: "Masa berlaku kupon sudah berakhir." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    if (
      coupon.max_uses !== null &&
      coupon.used_count + data.quantity > coupon.max_uses
    ) {
      return NextResponse.json(
        { ok: false, error: "Kuota pemakaian kupon ini sudah habis." },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    if (coupon.discount_type === "fixed_price") {
      unitPrice = Math.min(tier.price, Math.max(0, coupon.discount_value));
    } else if (coupon.discount_type === "amount_off") {
      unitPrice = Math.max(0, tier.price - coupon.discount_value);
    } else {
      const pct = Math.min(100, Math.max(0, coupon.discount_value));
      unitPrice = Math.max(0, Math.round((tier.price * (100 - pct)) / 100));
    }

    couponId = coupon.id;
    couponCode = coupon.code;
    couponLabel = coupon.label;
    couponUsedCountPrev = coupon.used_count;
  }

  // Optimistic concurrency update pada sold_count (dilindungi CHECK constraint DB)
  const { data: updatedTier, error: tierUpdateError } = await admin
    .from("ticket_tiers")
    .update({ sold_count: tier.sold_count + data.quantity })
    .eq("id", tier.id)
    .eq("sold_count", tier.sold_count)
    .eq("reserved_count", tier.reserved_count)
    .eq("partner_count", tier.partner_count)
    .select("id")
    .maybeSingle();

  if (tierUpdateError || !updatedTier) {
    return NextResponse.json(
      {
        ok: false,
        error: "Kuota berubah bersamaan atau tidak mencukupi. Silakan ulangi transaksi OTS.",
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const attendeeNames = normalizeAttendeeNames(
    undefined,
    data.quantity,
    data.customer_name
  );
  const nowIso = new Date().toISOString();
  const bookingCode = `T28-OTS-${generateShortHex(4)}`;
  const totalAmount = unitPrice * data.quantity;
  const discountAmount = Math.max(0, tier.price - unitPrice) * data.quantity;

  const { data: createdBooking, error: bookingError } = await admin
    .from("bookings")
    .insert({
      booking_code: bookingCode,
      session_id: data.session_id,
      tier_id: data.tier_id,
      channel: "ots",
      quantity: data.quantity,
      customer_name: data.customer_name,
      customer_phone: data.customer_phone || "-",
      customer_email: `ots-${bookingCode.toLowerCase()}@teater28.local`,
      institution: data.institution || "Umum",
      attendee_names: attendeeNames,
      unique_code: 0,
      total_amount: totalAmount,
      coupon_id: couponId,
      coupon_code: couponCode,
      coupon_label: couponLabel,
      unit_price: unitPrice,
      discount_amount: discountAmount,
      payment_proof_path: null,
      rejection_reason: null,
      status: "paid",
      expires_at: null,
      verified_at: nowIso,
    })
    .select("*")
    .single();

  if (bookingError || !createdBooking) {
    await admin
      .from("ticket_tiers")
      .update({ sold_count: tier.sold_count })
      .eq("id", tier.id);

    return NextResponse.json(
      { ok: false, error: `Gagal mencatat transaksi OTS: ${bookingError?.message ?? "Unknown"}` },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const ticketRows = attendeeNames.map((holderName) => ({
    ticket_code: `T28O-${generateShortHex(8)}`,
    session_id: data.session_id,
    tier_id: data.tier_id,
    source_type: "ots" as const,
    booking_id: createdBooking.id,
    holder_name: holderName,
    holder_institution: data.institution || "Umum",
    is_checked_in: data.auto_checkin,
    checked_in_at: data.auto_checkin ? nowIso : null,
    scanned_by: data.auto_checkin ? guard.staff.id : null,
  }));

  const { data: createdTickets, error: ticketsError } = await admin
    .from("tickets")
    .insert(ticketRows)
    .select("id, ticket_code, holder_name, is_checked_in");

  if (ticketsError) {
    await admin.from("bookings").delete().eq("id", createdBooking.id);
    await admin
      .from("ticket_tiers")
      .update({ sold_count: tier.sold_count })
      .eq("id", tier.id);

    return NextResponse.json(
      { ok: false, error: `Gagal menerbitkan tiket OTS: ${ticketsError.message}` },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  if (couponId) {
    await admin
      .from("ticket_coupons")
      .update({ used_count: couponUsedCountPrev + data.quantity })
      .eq("id", couponId);
  }

  return NextResponse.json(
    {
      ok: true,
      booking: createdBooking,
      tickets: createdTickets ?? [],
    },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
