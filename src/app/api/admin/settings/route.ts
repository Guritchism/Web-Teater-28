import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { appSettingsUpdateSchema } from "@/lib/validations/admin";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function PATCH(request: Request) {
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

  const parsed = appSettingsUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data pengaturan tidak valid.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const payload = {
    id: 1,
    bank_name: parsed.data.bank_name,
    account_number: parsed.data.account_number,
    account_holder: parsed.data.account_holder,
    qris_image_url: parsed.data.qris_image_url ?? null,
    join_cta_label: parsed.data.join_cta_label,
    join_cta_url: parsed.data.join_cta_url,
    join_cta_description: parsed.data.join_cta_description,
    drive_root_folder_id: parsed.data.drive_root_folder_id ?? null,
    youtube_playlist_ids: parsed.data.youtube_playlist_ids,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await admin
    .from("app_settings")
    .upsert(payload, { onConflict: "id" })
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { ok: false, error: `Gagal menyimpan pengaturan: ${error?.message ?? "Unknown"}` },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, settings: data },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
