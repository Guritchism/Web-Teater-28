import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { eventCreateSchema } from "@/lib/validations/admin";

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

  const parsed = eventCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data pementasan tidak valid.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("events")
    .insert({
      title: parsed.data.title,
      slug: parsed.data.slug,
      synopsis: parsed.data.synopsis,
      director: parsed.data.director,
      venue: parsed.data.venue,
      poster_url: parsed.data.poster_url ?? null,
      status: parsed.data.status,
      production_id: parsed.data.production_id ?? null,
    })
    .select("*")
    .single();

  if (error || !data) {
    const isDuplicate = error?.code === "23505";
    return NextResponse.json(
      {
        ok: false,
        error: isDuplicate
          ? "Slug URL pementasan sudah digunakan. Gunakan slug yang berbeda."
          : `Gagal membuat pementasan: ${error?.message ?? "Unknown"}`,
      },
      { status: isDuplicate ? 409 : 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, event: data },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
