import crypto from "node:crypto";
import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { invitationCreateSchema } from "@/lib/validations/admin";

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

  const parsed = invitationCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data tamu undangan tidak valid.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const ticketCode = `T28V-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

  const { data: created, error } = await admin
    .from("tickets")
    .insert({
      ticket_code: ticketCode,
      session_id: parsed.data.session_id,
      tier_id: null,
      source_type: "invitation",
      booking_id: null,
      holder_name: parsed.data.holder_name,
      holder_institution: parsed.data.holder_institution,
      checked_in_at: null,
      scanned_by: null,
    })
    .select("*")
    .single();

  if (error || !created) {
    return NextResponse.json(
      {
        ok: false,
        error: `Gagal menerbitkan tiket undangan: ${error?.message ?? "Unknown"}`,
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, ticket: created },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
