import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function POST() {
  try {
    const supabase = await createServerClient();
    await supabase.auth.signOut();
  } catch {
    // Tetap arahkan keluar bila cookie sesi sudah kadaluarsa
  }

  return NextResponse.json(
    { ok: true, redirect_url: "/admin/login" },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
