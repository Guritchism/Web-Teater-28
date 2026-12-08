import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json(
      { ok: false, error: "ID tiket undangan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data: ticket, error: findError } = await admin
    .from("tickets")
    .select("id, source_type, is_checked_in")
    .eq("id", id)
    .maybeSingle();

  if (findError || !ticket) {
    return NextResponse.json(
      { ok: false, error: "Tiket undangan tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (ticket.source_type !== "invitation") {
    return NextResponse.json(
      { ok: false, error: "Hanya tiket undangan yang dapat dihapus dari menu ini." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  if (ticket.is_checked_in) {
    return NextResponse.json(
      { ok: false, error: "Tiket undangan sudah check-in sehingga tidak dapat dihapus." },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const { error: deleteError } = await admin.from("tickets").delete().eq("id", id);
  if (deleteError) {
    return NextResponse.json(
      { ok: false, error: `Gagal menghapus tiket undangan: ${deleteError.message}` },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE_HEADERS });
}
