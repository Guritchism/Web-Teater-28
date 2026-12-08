import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendBookingPaidEmail } from "@/lib/services/email";
import { resendEmailSchema } from "@/lib/validations/admin";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

interface BookingWithTickets {
  id: string;
  booking_code: string;
  access_token: string;
  customer_name: string;
  total_amount: number;
  status: string;
  event_sessions: {
    session_name: string;
    session_datetime: string;
    events: { title: string; venue: string } | null;
  } | null;
  ticket_tiers: { name: string } | null;
  tickets: Array<{ ticket_code: string; holder_name: string }> | null;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json(
      { ok: false, error: "ID pesanan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format permintaan JSON tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = resendEmailSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Email tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data: bookingRaw, error: fetchError } = await admin
    .from("bookings")
    .select(
      `
      id,
      booking_code,
      access_token,
      customer_name,
      total_amount,
      status,
      event_sessions (
        session_name,
        session_datetime,
        events ( title, venue )
      ),
      ticket_tiers ( name ),
      tickets ( ticket_code, holder_name )
    `
    )
    .eq("id", id)
    .maybeSingle();

  const booking = bookingRaw as unknown as BookingWithTickets | null;

  if (fetchError || !booking) {
    return NextResponse.json(
      { ok: false, error: "Pesanan tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (booking.status !== "paid") {
    return NextResponse.json(
      { ok: false, error: "Kirim ulang e-tiket hanya tersedia untuk pesanan berstatus PAID." },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const { error: updateError } = await admin
    .from("bookings")
    .update({ customer_email: parsed.data.customer_email })
    .eq("id", id);

  if (updateError) {
    return NextResponse.json(
      { ok: false, error: `Gagal memperbarui alamat email: ${updateError.message}` },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const emailStatus = await sendBookingPaidEmail({
    to: parsed.data.customer_email,
    customerName: booking.customer_name,
    bookingCode: booking.booking_code,
    accessToken: booking.access_token,
    eventTitle: booking.event_sessions?.events?.title ?? "Pementasan UKM Teater 28",
    venue: booking.event_sessions?.events?.venue ?? "Gedung Kesenian",
    sessionName: booking.event_sessions?.session_name ?? "-",
    sessionDatetime: booking.event_sessions?.session_datetime ?? new Date().toISOString(),
    tierName: booking.ticket_tiers?.name ?? "-",
    totalAmount: booking.total_amount,
    tickets: booking.tickets ?? [],
  });

  return NextResponse.json(
    { ok: true, customer_email: parsed.data.customer_email, emailStatus },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
