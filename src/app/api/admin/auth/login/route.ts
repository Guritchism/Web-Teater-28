import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminLoginSchema } from "@/lib/validations/admin";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format permintaan JSON tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = adminLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Email atau kata sandi tidak valid.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const supabase = await createServerClient();
  const { data: authData, error: signInError } =
    await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

  if (signInError || !authData.user) {
    return NextResponse.json(
      { ok: false, error: "Email atau kata sandi salah." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data: staff, error: staffError } = await admin
    .from("admin_users")
    .select("id, role, full_name")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (staffError || !staff) {
    await supabase.auth.signOut();
    return NextResponse.json(
      {
        ok: false,
        error: "Akun ini tidak terdaftar sebagai pengurus atau petugas pintu.",
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const redirectUrl = staff.role === "gate_officer" ? "/admin/scanner" : "/admin";

  return NextResponse.json(
    {
      ok: true,
      role: staff.role,
      full_name: staff.full_name,
      redirect_url: redirectUrl,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
