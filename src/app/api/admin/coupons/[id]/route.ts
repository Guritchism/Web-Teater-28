import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { couponUpdateSchema } from "@/lib/validations/admin";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

const uuidSchema = z.uuid({ error: "ID kupon tidak valid." });

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { ok: false, error: "ID kupon tidak valid." },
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

  const parsed = couponUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data pembaruan kupon tidak valid.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("ticket_coupons")
    .update(parsed.data)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    const isDuplicate = error?.code === "23505";
    return NextResponse.json(
      {
        ok: false,
        error: isDuplicate
          ? "Kode kupon sudah dipakai kupon lain."
          : error?.message ?? "Kupon tidak ditemukan.",
      },
      { status: isDuplicate ? 409 : error ? 500 : 404, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, coupon: data },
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
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { ok: false, error: "ID kupon tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { error } = await admin.from("ticket_coupons").delete().eq("id", id);

  if (error) {
    return NextResponse.json(
      { ok: false, error: `Gagal menghapus kupon: ${error.message}` },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
