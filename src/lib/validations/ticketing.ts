import * as z from "zod";

export const MAX_PAYMENT_PROOF_BYTES = 2 * 1024 * 1024; // 2 MB

export const ALLOWED_PAYMENT_PROOF_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedPaymentProofMime =
  (typeof ALLOWED_PAYMENT_PROOF_MIME_TYPES)[number];

/**
 * Menormalisasi nomor telepon Indonesia menjadi format standar `08...`.
 * Contoh: `+62 812-3456-7890`, `6281234567890`, `81234567890` -> `081234567890`.
 */
export function normalizeIndonesianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) {
    return `0${digits.slice(2)}`;
  }
  if (digits.startsWith("8")) {
    return `0${digits}`;
  }
  return digits;
}

/**
 * Mengubah nomor WhatsApp ke format internasional `628...` untuk tautan `wa.me/62...`.
 */
export function toWhatsappInternationalPhone(raw: string): string {
  const normalized = normalizeIndonesianPhone(raw);
  if (normalized.startsWith("0")) {
    return `62${normalized.slice(1)}`;
  }
  return normalized;
}

/**
 * Memastikan daftar nama pemegang tiket berjumlah tepat `quantity`.
 * Elemen kosong pada indeks 0 diisi nama pemesan, indeks 1..N-1 diisi `Tamu 2 - [Nama Pemesan]`.
 */
export function normalizeAttendeeNames(
  attendees: string[] | undefined,
  quantity: number,
  customerName: string
): string[] {
  const cleanCustomer = customerName.trim();
  const result: string[] = [];

  for (let i = 0; i < quantity; i += 1) {
    const raw = attendees?.[i]?.trim() ?? "";
    if (raw.length > 0) {
      result.push(raw);
    } else if (i === 0) {
      result.push(cleanCustomer);
    } else {
      result.push(`Tamu ${i + 1} - ${cleanCustomer}`);
    }
  }

  return result;
}

/**
 * Mendeteksi tipe gambar valid (JPEG, PNG, WEBP) dari magic bytes biner file
 * untuk mencegah spoofing ekstensi atau MIME header.
 */
export function detectImageTypeFromMagicBytes(
  bytes: Uint8Array
): { mime: AllowedPaymentProofMime; ext: "jpg" | "png" | "webp" } | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // WEBP: "RIFF" .... "WEBP"
  const isRiff =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46;
  const isWebp =
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  if (isRiff && isWebp) {
    return { mime: "image/webp", ext: "webp" };
  }

  return null;
}

// Skema Zod v4

export const accessTokenSchema = z.uuid({
  error: "Tautan pesanan tidak valid.",
});

export const publicCheckoutSchema = z.object({
  session_id: z.uuid({ error: "Sesi pertunjukan tidak valid." }),
  tier_id: z.uuid({ error: "Kategori tiket tidak valid." }),
  quantity: z.coerce
    .number({ error: "Jumlah tiket harus berupa angka." })
    .int("Jumlah tiket harus berupa angka bulat.")
    .min(1, "Minimal pembelian 1 tiket.")
    .max(5, "Maksimal pembelian 5 tiket per transaksi."),
  customer_name: z
    .string({ error: "Nama lengkap wajib diisi." })
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter.")
    .max(120, "Nama lengkap maksimal 120 karakter."),
  customer_phone: z
    .string({ error: "Nomor WhatsApp wajib diisi." })
    .trim()
    .transform(normalizeIndonesianPhone)
    .refine(
      (v) => /^08\d{8,13}$/.test(v),
      "Nomor WhatsApp harus format Indonesia yang valid (contoh: 081234567890)."
    ),
  customer_email: z
    .email({ error: "Format alamat email tidak valid." })
    .transform((v) => v.trim().toLowerCase()),
  institution: z
    .string({ error: "Asal instansi/kampus wajib diisi." })
    .trim()
    .min(2, "Asal instansi/kampus minimal 2 karakter.")
    .max(120, "Nama instansi maksimal 120 karakter."),
  attendee_names: z
    .array(z.string().trim().max(120, "Nama pemegang tiket terlalu panjang."))
    .max(5)
    .optional(),
  coupon_code: z
    .string()
    .trim()
    .max(32, "Kode kupon maksimal 32 karakter.")
    .optional()
    .transform((v) => (v ? v.toUpperCase() : undefined)),
});

export const validateCouponSchema = z.object({
  session_id: z.uuid({ error: "Sesi pertunjukan tidak valid." }),
  tier_id: z.uuid({ error: "Tiket sesi tidak valid." }),
  quantity: z.coerce
    .number({ error: "Jumlah tiket harus berupa angka." })
    .int("Jumlah tiket harus berupa angka bulat.")
    .min(1, "Minimal 1 tiket.")
    .max(5, "Maksimal 5 tiket."),
  coupon_code: z
    .string({ error: "Masukkan kode kupon." })
    .trim()
    .min(2, "Kode kupon minimal 2 karakter.")
    .max(32, "Kode kupon maksimal 32 karakter.")
    .transform((v) => v.toUpperCase()),
});

export const bookingLookupSchema = z.object({
  booking_code: z
    .string({ error: "Kode booking wajib diisi." })
    .trim()
    .min(3, "Kode booking tidak valid.")
    .max(32, "Kode booking terlalu panjang.")
    .transform((v) => v.toUpperCase()),
  contact: z
    .string({ error: "Masukkan No. WhatsApp atau Email yang digunakan saat memesan." })
    .trim()
    .min(5, "Masukkan No. WhatsApp atau Email yang valid.")
    .max(160, "Input kontak terlalu panjang."),
});

export type PublicCheckoutInput = z.infer<typeof publicCheckoutSchema>;
export type BookingLookupInput = z.infer<typeof bookingLookupSchema>;
