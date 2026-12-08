import { NextResponse } from "next/server";
import * as z from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendBookingPaidEmail } from "@/lib/services/email";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

interface BookingDetailForEmail {
  booking_code: string;
  access_token: string;
  customer_name: string;
  customer_email: string;
  total_amount: number;
  event_sessions: {
    session_name: string;
    session_datetime: string;
    events: { title: string; venue: string } | null;
  } | null;
  ticket_tiers: { name: string } | null;
}

export async function POST(
  _request: Request,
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

  const admin = createAdminClient();
  const { data: rpcResult, error: rpcError } = await admin.rpc("approve_booking", {
    p_booking_id: id,
  });

  if (rpcError || !rpcResult) {
    const msg = rpcError?.message ?? "";
    const friendly = msg.includes("ALREADY_PAID")
      ? "Pesanan ini sudah berstatus PAID."
      : msg.includes("INVALID_STATUS")
        ? "Pesanan yang sudah kedaluwarsa atau dibatalkan tidak bisa dikonfirmasi."
        : msg.includes("BOOKING_NOT_FOUND")
          ? "Pesanan tidak ditemukan."
          : `Gagal mengonfirmasi pesanan: ${msg}`;

    return NextResponse.json(
      { ok: false, error: friendly },
      { status: msg.includes("NOT_FOUND") ? 404 : 409, headers: NO_STORE_HEADERS }
    );
  }

  const { data: bookingRaw } = await admin
    .from("bookings")
    .select(
      `
      booking_code,
      access_token,
      customer_name,
      customer_email,
      total_amount,
      event_sessions (
        session_name,
        session_datetime,
        events ( title, venue )
      ),
      ticket_tiers ( name )
    `
    )
    .eq("id", id)
    .maybeSingle();

  const detail = bookingRaw as unknown as BookingDetailForEmail | null;

  let emailStatus = {
    status: "skipped_unconfigured" as "sent" | "skipped_unconfigured" | "failed",
    message: "Detail email tidak tersedia.",
  };

  if (detail && detail.customer_email && detail.customer_email.includes("@")) {
    emailStatus = await sendBookingPaidEmail({
      to: detail.customer_email,
      customerName: detail.customer_name,
      bookingCode: detail.booking_code,
      accessToken: detail.access_token,
      eventTitle: detail.event_sessions?.events?.title ?? "Pementasan UKM Teater 28",
      venue: detail.event_sessions?.events?.venue ?? "Gedung Kesenian",
      sessionName: detail.event_sessions?.session_name ?? "-",
      sessionDatetime: detail.event_sessions?.session_datetime ?? new Date().toISOString(),
      tierName: detail.ticket_tiers?.name ?? "-",
      totalAmount: detail.total_amount,
      tickets: rpcResult.tickets.map((t) => ({
        ticket_code: t.ticket_code,
        holder_name: t.holder_name,
      })),
    });
  }

  return NextResponse.json(
    {
      ok: true,
      result: rpcResult,
      emailStatus,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
