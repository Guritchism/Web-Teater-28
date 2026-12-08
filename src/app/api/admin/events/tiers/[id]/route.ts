import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { tierUpdateSchema } from "@/lib/validations/admin";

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
      { ok: false, error: "ID kategori tiket tidak valid." },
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

  const parsed = tierUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data pembaruan kategori tidak valid.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();

  if (typeof parsed.data.quota === "number") {
    const { data: currentTier, error: fetchError } = await admin
      .from("ticket_tiers")
      .select("reserved_count, sold_count, partner_count")
      .eq("id", id)
      .maybeSingle();

    if (fetchError || !currentTier) {
      return NextResponse.json(
        { ok: false, error: "Kategori tiket tidak ditemukan." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const usedCount =
      currentTier.reserved_count +
      currentTier.sold_count +
      currentTier.partner_count;

    if (parsed.data.quota < usedCount) {
      return NextResponse.json(
        {
          ok: false,
          error: `Kuota baru (${parsed.data.quota}) tidak boleh kurang dari total kuota yang sudah terpakai/tertahan (${usedCount}).`,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
  }

  const { data, error } = await admin
    .from("ticket_tiers")
    .update(parsed.data)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    const isCheckViolation = error.code === "23514";
    return NextResponse.json(
      {
        ok: false,
        error: isCheckViolation
          ? "Kuota baru lebih kecil dari jumlah tiket tertahan, terjual, dan alokasi sekolah."
          : `Gagal memperbarui kategori tiket: ${error.message}`,
      },
      { status: isCheckViolation ? 409 : 500, headers: NO_STORE_HEADERS }
    );
  }

  if (!data) {
    return NextResponse.json(
      { ok: false, error: "Kategori tiket tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, tier: data },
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
      { ok: false, error: "ID kategori tiket tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { error } = await admin.from("ticket_tiers").delete().eq("id", id);

  if (error) {
    const isRestrict = error.code === "23503";
    return NextResponse.json(
      {
        ok: false,
        error: isRestrict
          ? "Kategori tidak bisa dihapus karena sudah terkait transaksi/alokasi. Gunakan sakelar Tutup saja."
          : `Gagal menghapus kategori tiket: ${error.message}`,
      },
      { status: isRestrict ? 409 : 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE_HEADERS });
}
