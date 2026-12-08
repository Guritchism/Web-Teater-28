import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { partnerUpdateSchema } from "@/lib/validations/admin";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json(
      { ok: false, error: "ID kerja sama tidak valid." },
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

  const parsed = partnerUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data pembaruan kerja sama tidak valid.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data: current, error: findError } = await admin
    .from("partner_allocations")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (findError || !current) {
    return NextResponse.json(
      { ok: false, error: "Data kerja sama sekolah tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const newQuantity = parsed.data.ticket_quantity;
  let adjustedTier = false;
  let prevTierPartnerCount = 0;

  if (typeof newQuantity === "number" && newQuantity !== current.ticket_quantity) {
    if (newQuantity < current.checked_in_count) {
      return NextResponse.json(
        {
          ok: false,
          error: `Kuota baru (${newQuantity}) tidak boleh lebih kecil dari jumlah siswa yang sudah check-in (${current.checked_in_count}).`,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const delta = newQuantity - current.ticket_quantity;
    const { data: tier, error: tierError } = await admin
      .from("ticket_tiers")
      .select("id, quota, reserved_count, sold_count, partner_count")
      .eq("id", current.tier_id)
      .maybeSingle();

    if (tierError || !tier) {
      return NextResponse.json(
        { ok: false, error: "Kategori tiket terkait tidak ditemukan." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    prevTierPartnerCount = tier.partner_count;
    const remaining =
      tier.quota - (tier.reserved_count + tier.sold_count + tier.partner_count);
    if (delta > 0 && remaining < delta) {
      return NextResponse.json(
        {
          ok: false,
          error: `Penambahan kuota (+${delta}) melebihi sisa kuota kategori (${Math.max(0, remaining)}).`,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const { data: updatedTier, error: tierUpError } = await admin
      .from("ticket_tiers")
      .update({
        partner_count: Math.max(0, tier.partner_count + delta),
      })
      .eq("id", tier.id)
      .eq("partner_count", tier.partner_count)
      .select("id")
      .maybeSingle();

    if (tierUpError || !updatedTier) {
      return NextResponse.json(
        {
          ok: false,
          error: "Gagal menyesuaikan kuota kategori. Silakan coba lagi.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    adjustedTier = true;
  }

  const { data: updated, error: updateError } = await admin
    .from("partner_allocations")
    .update(parsed.data)
    .eq("id", id)
    .select("*")
    .single();

  if (updateError || !updated) {
    if (adjustedTier) {
      await admin
        .from("ticket_tiers")
        .update({ partner_count: prevTierPartnerCount })
        .eq("id", current.tier_id);
    }

    return NextResponse.json(
      {
        ok: false,
        error: `Gagal memperbarui kerja sama: ${updateError?.message ?? "Unknown"}`,
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, partner: updated },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json(
      { ok: false, error: "ID kerja sama tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data: current, error: findError } = await admin
    .from("partner_allocations")
    .select("id, tier_id, ticket_quantity, checked_in_count")
    .eq("id", id)
    .maybeSingle();

  if (findError || !current) {
    return NextResponse.json(
      { ok: false, error: "Data kerja sama tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (current.checked_in_count > 0) {
    return NextResponse.json(
      {
        ok: false,
        error: "Alokasi tidak dapat dihapus karena sudah ada peserta yang check-in.",
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const { error: deleteError } = await admin
    .from("partner_allocations")
    .delete()
    .eq("id", id);

  if (deleteError) {
    return NextResponse.json(
      { ok: false, error: `Gagal menghapus alokasi: ${deleteError.message}` },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const { data: tier } = await admin
    .from("ticket_tiers")
    .select("partner_count")
    .eq("id", current.tier_id)
    .maybeSingle();

  if (tier) {
    await admin
      .from("ticket_tiers")
      .update({
        partner_count: Math.max(0, tier.partner_count - current.ticket_quantity),
      })
      .eq("id", current.tier_id);
  }

  return NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE_HEADERS });
}
