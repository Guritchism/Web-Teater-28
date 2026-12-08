import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { createGateStaffSchema } from "@/lib/validations/admin";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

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

  const parsed = createGateStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data petugas tidak valid.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();

  const { data: createdAuth, error: createAuthError } =
    await admin.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        full_name: parsed.data.full_name,
      },
    });

  if (createAuthError || !createdAuth.user) {
    const msg = createAuthError?.message?.toLowerCase() ?? "";
    const friendly = msg.includes("already") || msg.includes("registered")
      ? "Email tersebut sudah terdaftar di sistem autentikasi."
      : `Gagal membuat akun petugas: ${createAuthError?.message ?? "Unknown"}`;
    return NextResponse.json(
      { ok: false, error: friendly },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const { data: staffRow, error: insertError } = await admin
    .from("admin_users")
    .insert({
      id: createdAuth.user.id,
      email: parsed.data.email,
      full_name: parsed.data.full_name,
      role: "gate_officer",
    })
    .select("*")
    .single();

  if (insertError || !staffRow) {
    await admin.auth.admin.deleteUser(createdAuth.user.id);
    return NextResponse.json(
      { ok: false, error: "Gagal menyimpan profil petugas pintu ke database." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, staff: staffRow },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
