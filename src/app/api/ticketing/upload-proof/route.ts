import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ALLOWED_PAYMENT_PROOF_MIME_TYPES,
  MAX_PAYMENT_PROOF_BYTES,
  accessTokenSchema,
  detectImageTypeFromMagicBytes,
  type AllowedPaymentProofMime,
} from "@/lib/validations/ticketing";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format unggahan harus multipart/form-data." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const rawToken = formData.get("access_token");
  const tokenCheck = accessTokenSchema.safeParse(
    typeof rawToken === "string" ? rawToken.trim() : ""
  );
  if (!tokenCheck.success) {
    return NextResponse.json(
      { ok: false, error: "Token pesanan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const rawFile = formData.get("file");
  if (!(rawFile instanceof File)) {
    return NextResponse.json(
      { ok: false, error: "Berkas bukti pembayaran wajib dilampirkan." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (rawFile.size <= 0) {
    return NextResponse.json(
      { ok: false, error: "Berkas bukti pembayaran kosong." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (rawFile.size > MAX_PAYMENT_PROOF_BYTES) {
    return NextResponse.json(
      { ok: false, error: "Ukuran berkas maksimal adalah 2 MB." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (
    !ALLOWED_PAYMENT_PROOF_MIME_TYPES.includes(
      rawFile.type as AllowedPaymentProofMime
    )
  ) {
    return NextResponse.json(
      { ok: false, error: "Format gambar harus JPG, PNG, atau WEBP." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const arrayBuffer = await rawFile.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const detected = detectImageTypeFromMagicBytes(bytes);

  if (!detected) {
    return NextResponse.json(
      {
        ok: false,
        error: "Isi berkas bukan gambar JPG, PNG, atau WEBP yang valid.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Konfigurasi penyimpanan bukti bayar belum siap." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  try {
    await admin.rpc("expire_pending_bookings");
  } catch {
    // Best-effort lazy expiration sebelum cek status pesanan
  }

  const { data: booking, error: fetchError } = await admin
    .from("bookings")
    .select("id, booking_code, status, expires_at")
    .eq("access_token", tokenCheck.data)
    .maybeSingle();

  if (fetchError || !booking) {
    return NextResponse.json(
      { ok: false, error: "Pesanan tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (booking.status !== "pending" && booking.status !== "rejected") {
    const statusMessageMap: Record<string, string> = {
      waiting_verification:
        "Bukti pembayaran sudah diunggah dan sedang menunggu verifikasi panitia.",
      paid: "Pesanan ini sudah lunas dan e-tiket telah diterbitkan.",
      expired: "Batas waktu pembayaran telah berakhir dan pesanan kedaluwarsa.",
      cancelled: "Pesanan ini telah dibatalkan oleh panitia.",
    };
    return NextResponse.json(
      {
        ok: false,
        error:
          statusMessageMap[booking.status] ??
          "Status pesanan tidak mengizinkan unggah bukti bayar.",
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  if (
    !booking.expires_at ||
    new Date(booking.expires_at).getTime() <= Date.now()
  ) {
    return NextResponse.json(
      { ok: false, error: "Batas waktu pembayaran telah berakhir." },
      { status: 410, headers: NO_STORE_HEADERS }
    );
  }

  const safeCode = booking.booking_code.replace(/[^A-Za-z0-9-_]/g, "");
  const storagePath = `bookings/${safeCode}/${Date.now()}.${detected.ext}`;

  const { error: uploadError } = await admin.storage
    .from("payment-proofs")
    .upload(storagePath, Buffer.from(bytes), {
      contentType: detected.mime,
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json(
      { ok: false, error: "Gagal mengunggah bukti bayar ke penyimpanan aman." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const { data: updatedRows, error: updateError } = await admin
    .from("bookings")
    .update({
      payment_proof_path: storagePath,
      status: "waiting_verification",
      rejection_reason: null,
    })
    .eq("id", booking.id)
    .in("status", ["pending", "rejected"])
    .select("id");

  if (updateError || !updatedRows || updatedRows.length === 0) {
    // Hapus berkas baru terunggah agar tidak meninggalkan file yatim di storage privat
    await admin.storage.from("payment-proofs").remove([storagePath]);
    return NextResponse.json(
      {
        ok: false,
        error: "Gagal memperbarui status pesanan. Silakan muat ulang halaman dan coba lagi.",
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      status: "waiting_verification",
      message:
        "Bukti pembayaran berhasil diunggah. Pesanan Anda sedang menunggu verifikasi panitia.",
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
