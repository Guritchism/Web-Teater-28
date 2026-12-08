import { NextResponse } from "next/server";
import * as z from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  bookingLookupSchema,
  normalizeIndonesianPhone,
} from "@/lib/validations/ticketing";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

const GENERIC_NOT_FOUND_MESSAGE =
  "Pesanan tidak ditemukan. Pastikan Kode Booking dan No. WhatsApp atau Email yang dimasukkan sudah benar.";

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

  const parsed = bookingLookupSchema.safeParse(body);
  if (!parsed.success) {
    const flattened = z.flattenError(parsed.error);
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Kode booking dan kontak wajib diisi.";
    return NextResponse.json(
      {
        ok: false,
        error: firstIssue,
        fieldErrors: flattened.fieldErrors,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Konfigurasi layanan pelacakan pesanan belum siap." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const { booking_code, contact } = parsed.data;

  const { data: booking, error } = await admin
    .from("bookings")
    .select("id, booking_code, access_token, customer_phone, customer_email")
    .eq("booking_code", booking_code)
    .maybeSingle();

  if (error || !booking) {
    return NextResponse.json(
      { ok: false, error: GENERIC_NOT_FOUND_MESSAGE },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  let isMatched = false;
  if (contact.includes("@")) {
    isMatched =
      contact.trim().toLowerCase() === booking.customer_email.trim().toLowerCase();
  } else {
    const inputPhone = normalizeIndonesianPhone(contact);
    const storedPhone = normalizeIndonesianPhone(booking.customer_phone);
    isMatched = inputPhone.length >= 10 && inputPhone === storedPhone;
  }

  if (!isMatched) {
    return NextResponse.json(
      { ok: false, error: GENERIC_NOT_FOUND_MESSAGE },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      booking_code: booking.booking_code,
      access_token: booking.access_token,
      redirect_url: `/booking/${booking.access_token}`,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
