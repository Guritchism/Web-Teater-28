import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { productionCreateSchema } from "@/lib/validations/admin";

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

  const parsed = productionCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data karya pementasan tidak valid.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("productions")
    .insert(parsed.data)
    .select("*")
    .single();

  if (error || !data) {
    const isDuplicate = error?.code === "23505";
    return NextResponse.json(
      {
        ok: false,
        error: isDuplicate
          ? "Slug karya sudah digunakan. Gunakan slug lain."
          : `Gagal menyimpan karya: ${error?.message ?? "Unknown"}`,
      },
      { status: isDuplicate ? 409 : 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, production: data },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
