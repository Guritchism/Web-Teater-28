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
      { ok: false, error: "ID akun petugas tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (id === guard.staff.id) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak dapat menghapus akun sendiri." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data: target, error: findError } = await admin
    .from("admin_users")
    .select("id, role")
    .eq("id", id)
    .maybeSingle();

  if (findError || !target) {
    return NextResponse.json(
      { ok: false, error: "Akun petugas tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (target.role !== "gate_officer") {
    return NextResponse.json(
      {
        ok: false,
        error: "Hanya akun petugas pintu (gate_officer) yang dapat dihapus dari halaman ini.",
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const { error: deleteRowError } = await admin
    .from("admin_users")
    .delete()
    .eq("id", id);

  if (deleteRowError) {
    return NextResponse.json(
      { ok: false, error: `Gagal menghapus data petugas: ${deleteRowError.message}` },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const { error: deleteAuthError } = await admin.auth.admin.deleteUser(id);
  if (deleteAuthError) {
    return NextResponse.json(
      {
        ok: false,
        error: `Profil dihapus, namun gagal menghapus kredensial Auth: ${deleteAuthError.message}`,
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE_HEADERS });
}
