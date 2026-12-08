import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { couponCreateSchema } from "@/lib/validations/admin";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function GET() {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("ticket_coupons")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { ok: false, error: `Gagal memuat daftar kupon: ${error.message}` },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, coupons: data ?? [] },
    { status: 200, headers: NO_STORE_HEADERS }
  );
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

  const parsed = couponCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data kupon tidak valid.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("ticket_coupons")
    .insert({
      code: parsed.data.code,
      label: parsed.data.label,
      event_id: parsed.data.event_id,
      discount_type: parsed.data.discount_type,
      discount_value: parsed.data.discount_value,
      max_uses: parsed.data.max_uses,
      is_active: parsed.data.is_active,
      expires_at: parsed.data.expires_at,
    })
    .select("*")
    .single();

  if (error || !data) {
    const isDuplicate = error?.code === "23505";
    return NextResponse.json(
      {
        ok: false,
        error: isDuplicate
          ? "Kode kupon sudah digunakan. Gunakan kode lain."
          : `Gagal membuat kupon: ${error?.message ?? "Unknown"}`,
      },
      { status: isDuplicate ? 409 : 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, coupon: data },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
