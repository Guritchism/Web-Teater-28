import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { sessionUpdateSchema } from "@/lib/validations/admin";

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
      { ok: false, error: "ID sesi tidak valid." },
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

  const parsed = sessionUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data pembaruan sesi tidak valid.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("event_sessions")
    .update(parsed.data)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { ok: false, error: `Gagal memperbarui sesi: ${error.message}` },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  if (!data) {
    return NextResponse.json(
      { ok: false, error: "Sesi pertunjukan tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, session: data },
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
      { ok: false, error: "ID sesi tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { error } = await admin.from("event_sessions").delete().eq("id", id);

  if (error) {
    const isRestrict = error.code === "23503";
    return NextResponse.json(
      {
        ok: false,
        error: isRestrict
          ? "Sesi tidak bisa dihapus karena sudah memiliki pesanan/tiket. Nonaktifkan saja sesi ini."
          : `Gagal menghapus sesi: ${error.message}`,
      },
      { status: isRestrict ? 409 : 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE_HEADERS });
}
