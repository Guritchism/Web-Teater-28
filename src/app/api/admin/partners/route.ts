import crypto from "node:crypto";
import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { partnerCreateSchema } from "@/lib/validations/admin";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

function buildPartnerCode(schoolName: string): string {
  const prefix =
    schoolName
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 5) || "MITRA";
  const rand = crypto.randomInt(100, 999);
  const suffix = crypto.randomBytes(1).toString("hex").toUpperCase();
  return `KLS-${prefix}-${rand}${suffix}`;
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

  const parsed = partnerCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data kerja sama sekolah tidak valid.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const data = parsed.data;
  const admin = createAdminClient();

  try {
    await admin.rpc("expire_pending_bookings");
  } catch {
    // Best-effort lazy expiration
  }

  const { data: tier, error: tierError } = await admin
    .from("ticket_tiers")
    .select("id, session_id, quota, reserved_count, sold_count, partner_count")
    .eq("id", data.tier_id)
    .maybeSingle();

  if (tierError || !tier) {
    return NextResponse.json(
      { ok: false, error: "Kategori tiket tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (tier.session_id !== data.session_id) {
    return NextResponse.json(
      { ok: false, error: "Kategori tiket tidak sesuai dengan sesi yang dipilih." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const remaining =
    tier.quota - (tier.reserved_count + tier.sold_count + tier.partner_count);
  if (remaining < data.ticket_quantity) {
    return NextResponse.json(
      {
        ok: false,
        error: `Sisa kuota kategori ini hanya ${Math.max(0, remaining)} tiket.`,
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const { data: updatedTier, error: tierUpdateError } = await admin
    .from("ticket_tiers")
    .update({ partner_count: tier.partner_count + data.ticket_quantity })
    .eq("id", tier.id)
    .eq("partner_count", tier.partner_count)
    .eq("reserved_count", tier.reserved_count)
    .eq("sold_count", tier.sold_count)
    .select("id")
    .maybeSingle();

  if (tierUpdateError || !updatedTier) {
    return NextResponse.json(
      {
        ok: false,
        error: "Kuota berubah bersamaan atau tidak mencukupi. Silakan coba lagi.",
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const partnerCode = buildPartnerCode(data.school_or_partner_name);
  const { data: created, error: insertError } = await admin
    .from("partner_allocations")
    .insert({
      partner_code: partnerCode,
      session_id: data.session_id,
      tier_id: data.tier_id,
      school_or_partner_name: data.school_or_partner_name,
      pic_name: data.pic_name,
      pic_phone: data.pic_phone,
      ticket_quantity: data.ticket_quantity,
      agreed_amount: data.agreed_amount,
      payment_status: data.payment_status,
      notes: data.notes ?? null,
    })
    .select("*")
    .single();

  if (insertError || !created) {
    await admin
      .from("ticket_tiers")
      .update({ partner_count: tier.partner_count })
      .eq("id", tier.id);

    return NextResponse.json(
      {
        ok: false,
        error: `Gagal menyimpan alokasi kolektif: ${insertError?.message ?? "Unknown"}`,
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, partner: created },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
