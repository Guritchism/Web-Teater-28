import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { sessionCreateSchema } from "@/lib/validations/admin";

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

  const parsed = sessionCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data sesi pertunjukan tidak valid.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { price, quota, ...sessionPayload } = parsed.data;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("event_sessions")
    .insert(sessionPayload)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { ok: false, error: `Gagal menambah sesi: ${error?.message ?? "Unknown"}` },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  // Otomatis buat 1 tarif reguler (Tiket Umum) jika harga & kuota diisi sekaligus
  let createdTier = null;
  if (typeof price === "number" && typeof quota === "number") {
    const { data: tierData, error: tierError } = await admin
      .from("ticket_tiers")
      .insert({
        session_id: data.id,
        name: "Tiket Umum",
        price,
        quota,
        is_open: true,
      })
      .select("*")
      .single();

    if (tierError) {
      await admin.from("event_sessions").delete().eq("id", data.id);
      return NextResponse.json(
        {
          ok: false,
          error: `Gagal mengatur harga & kuota sesi: ${tierError.message}`,
        },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
    createdTier = tierData;
  }

  return NextResponse.json(
    { ok: true, session: data, tier: createdTier },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
