import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { visionMissionUpdateSchema } from "@/lib/validations/admin";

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

  const parsed = visionMissionUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error:
          parsed.error.issues[0]?.message ?? "Data Visi & Misi tidak valid.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("app_settings")
    .upsert(
      {
        id: 1,
        organization_period: parsed.data.organization_period,
        vision_text: parsed.data.vision_text,
        mission_items: parsed.data.mission_items,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    )
    .select("organization_period, vision_text, mission_items")
    .single();

  if (error || !data) {
    return NextResponse.json(
      {
        ok: false,
        error: `Gagal menyimpan Visi & Misi: ${error?.message ?? "Unknown"}`,
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, visionMission: data },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
