import * as z from "zod";

export const MAX_PUBLIC_ASSET_BYTES = 5 * 1024 * 1024; // 5 MB (foto pengurus, pengumuman, QRIS)
export const MAX_HIGH_RES_ASSET_BYTES = 20 * 1024 * 1024; // 20 MB (poster acara, poster karya, dokumentasi)

export const ALLOWED_PUBLIC_ASSET_FOLDERS = [
  "posters",
  "documentation",
  "qris",
  "content",
] as const;

export type PublicAssetFolder = (typeof ALLOWED_PUBLIC_ASSET_FOLDERS)[number];

export function slugifyText(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function isValidUrlOrRelativePath(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isValidNullableImageUrl(value: string | null | undefined): boolean {
  if (value === null || value === undefined) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return isValidUrlOrRelativePath(trimmed);
}

// Login admin dan petugas pintu

export const adminLoginSchema = z.object({
  email: z
    .email({ error: "Format email tidak valid." })
    .transform((v) => v.trim().toLowerCase()),
  password: z
    .string({ error: "Kata sandi wajib diisi." })
    .min(6, "Kata sandi minimal 6 karakter.")
    .max(200, "Kata sandi terlalu panjang."),
});

// CRUD events, sesi, dan kategori tiket

export const eventStatusSchema = z.enum(["draft", "published", "closed"]);

export const eventCreateSchema = z.object({
  title: z
    .string({ error: "Judul pementasan wajib diisi." })
    .trim()
    .min(2, "Judul pementasan minimal 2 karakter.")
    .max(160, "Judul pementasan maksimal 160 karakter."),
  slug: z
    .string({ error: "Slug URL wajib diisi." })
    .trim()
    .min(2, "Slug minimal 2 karakter.")
    .max(160, "Slug maksimal 160 karakter.")
    .transform(slugifyText)
    .refine(
      (v) => /^[a-z0-9-]+$/.test(v) && v.length >= 2,
      "Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung (-)."
    ),
  synopsis: z
    .string()
    .trim()
    .max(5000, "Sinopsis maksimal 5000 karakter.")
    .default(""),
  director: z
    .string()
    .trim()
    .max(120, "Nama sutradara maksimal 120 karakter.")
    .default(""),
  venue: z
    .string()
    .trim()
    .max(200, "Nama lokasi/venue maksimal 200 karakter.")
    .default(""),
  poster_url: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine(isValidNullableImageUrl, "URL poster tidak valid."),
  status: eventStatusSchema.default("draft"),
  production_id: z
    .union([z.uuid({ error: "ID produksi tidak valid." }), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v ? v : null)),
});

export const eventUpdateSchema = eventCreateSchema.partial();

export const sessionCreateSchema = z.object({
  event_id: z.uuid({ error: "ID event tidak valid." }),
  session_name: z
    .string({ error: "Nama sesi wajib diisi." })
    .trim()
    .min(2, "Nama sesi minimal 2 karakter.")
    .max(120, "Nama sesi maksimal 120 karakter."),
  session_datetime: z
    .string({ error: "Tanggal & waktu sesi wajib diisi." })
    .trim()
    .refine(
      (v) => !Number.isNaN(new Date(v).getTime()),
      "Format tanggal & waktu sesi tidak valid."
    )
    .transform((v) => new Date(v).toISOString()),
  is_active: z.boolean().default(true),
  price: z.coerce
    .number({ error: "Harga tiket harus berupa angka." })
    .int("Harga tiket harus bilangan bulat.")
    .min(0, "Harga tiket minimal Rp 0.")
    .optional(),
  quota: z.coerce
    .number({ error: "Kuota tiket harus berupa angka." })
    .int("Kuota tiket harus bilangan bulat.")
    .min(0, "Kuota tiket minimal 0.")
    .optional(),
});

export const sessionUpdateSchema = sessionCreateSchema
  .omit({ event_id: true, price: true, quota: true })
  .partial();

export const tierCreateSchema = z.object({
  session_id: z.uuid({ error: "ID sesi tidak valid." }),
  name: z
    .string({ error: "Nama kategori tiket wajib diisi." })
    .trim()
    .min(2, "Nama kategori minimal 2 karakter.")
    .max(100, "Nama kategori maksimal 100 karakter."),
  price: z.coerce
    .number({ error: "Harga tiket harus berupa angka." })
    .int("Harga tiket harus bilangan bulat.")
    .min(0, "Harga tiket minimal Rp 0."),
  quota: z.coerce
    .number({ error: "Kuota tiket harus berupa angka." })
    .int("Kuota tiket harus bilangan bulat.")
    .min(0, "Kuota tiket minimal 0."),
  is_open: z.boolean().default(true),
});

export const tierUpdateSchema = tierCreateSchema
  .omit({ session_id: true })
  .partial();

// Pengaturan aplikasi dan akun petugas pintu

export const appSettingsUpdateSchema = z.object({
  bank_name: z.string().trim().max(100, "Nama bank terlalu panjang.").default(""),
  account_number: z
    .string()
    .trim()
    .max(60, "Nomor rekening terlalu panjang.")
    .default(""),
  account_holder: z
    .string()
    .trim()
    .min(2, "Nama pemilik rekening wajib diisi.")
    .max(140, "Nama pemilik rekening terlalu panjang."),
  qris_image_url: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine(isValidNullableImageUrl, "URL gambar QRIS tidak valid.")
    .transform((v) => (v ? v : null)),
  join_cta_label: z
    .string()
    .trim()
    .min(2, "Label tombol Mari Bergabung wajib diisi.")
    .max(80, "Label tombol maksimal 80 karakter."),
  join_cta_url: z
    .string()
    .trim()
    .refine(
      isValidUrlOrRelativePath,
      "URL tujuan Mari Bergabung harus diawali https://, http://, atau /."
    ),
  join_cta_description: z
    .string()
    .trim()
    .min(5, "Deskripsi blok Mari Bergabung minimal 5 karakter.")
    .max(500, "Deskripsi maksimal 500 karakter."),
  drive_root_folder_id: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  youtube_playlist_ids: z
    .array(z.string().trim().min(1))
    .max(20, "Maksimal 20 Playlist ID YouTube.")
    .default([]),
});

export const createGateStaffSchema = z.object({
  full_name: z
    .string({ error: "Nama lengkap wajib diisi." })
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter.")
    .max(120, "Nama lengkap maksimal 120 karakter."),
  email: z
    .email({ error: "Format alamat email tidak valid." })
    .transform((v) => v.trim().toLowerCase()),
  password: z
    .string({ error: "Kata sandi wajib diisi." })
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(200, "Kata sandi terlalu panjang."),
});

import { normalizeIndonesianPhone } from "@/lib/validations/ticketing";

// Validasi pesanan, OTS, kolektif sekolah, dan tamu undangan

export const otsSaleSchema = z.object({
  session_id: z.uuid({ error: "Sesi pertunjukan tidak valid." }),
  tier_id: z.uuid({ error: "Kategori tiket tidak valid." }),
  quantity: z.coerce
    .number({ error: "Jumlah tiket harus berupa angka." })
    .int("Jumlah tiket harus bilangan bulat.")
    .min(1, "Minimal 1 tiket per transaksi OTS.")
    .max(5, "Maksimal 5 tiket per transaksi OTS."),
  customer_name: z
    .string({ error: "Nama pembeli wajib diisi." })
    .trim()
    .min(2, "Nama pembeli minimal 2 karakter.")
    .max(120, "Nama pembeli terlalu panjang."),
  institution: z
    .string()
    .trim()
    .max(120, "Nama instansi maksimal 120 karakter.")
    .default("Umum"),
  customer_phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .transform((v) => (v ? normalizeIndonesianPhone(v) : "-")),
  coupon_code: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => (v ? v.toUpperCase() : undefined)),
  auto_checkin: z.boolean().default(false),
});

export const rejectCancelOrderSchema = z.object({
  action: z.enum(["reject", "cancel"]),
  reason: z
    .string({ error: "Alasan penolakan atau pembatalan wajib diisi." })
    .trim()
    .min(3, "Alasan minimal 3 karakter.")
    .max(500, "Alasan maksimal 500 karakter."),
});

export const resendEmailSchema = z.object({
  customer_email: z
    .email({ error: "Format alamat email baru tidak valid." })
    .transform((v) => v.trim().toLowerCase()),
});

export const partnerPaymentStatusSchema = z.enum(["unpaid", "dp", "paid"]);

export const partnerCreateSchema = z.object({
  session_id: z.uuid({ error: "Sesi pertunjukan tidak valid." }),
  tier_id: z.uuid({ error: "Kategori tiket tidak valid." }),
  school_or_partner_name: z
    .string({ error: "Nama sekolah/instansi wajib diisi." })
    .trim()
    .min(2, "Nama sekolah/instansi minimal 2 karakter.")
    .max(160, "Nama sekolah/instansi terlalu panjang."),
  pic_name: z
    .string({ error: "Nama PIC/Guru wajib diisi." })
    .trim()
    .min(2, "Nama PIC/Guru minimal 2 karakter.")
    .max(120, "Nama PIC/Guru terlalu panjang."),
  pic_phone: z
    .string({ error: "Nomor WhatsApp PIC wajib diisi." })
    .trim()
    .transform(normalizeIndonesianPhone)
    .refine(
      (v) => /^08\d{8,13}$/.test(v),
      "Nomor WhatsApp PIC harus format Indonesia yang valid (contoh: 081234567890)."
    ),
  ticket_quantity: z.coerce
    .number({ error: "Kuota kesepakatan harus berupa angka." })
    .int("Kuota kesepakatan harus bilangan bulat.")
    .min(1, "Kuota kesepakatan minimal 1 tiket."),
  agreed_amount: z.coerce
    .number({ error: "Nominal kesepakatan harus berupa angka." })
    .int("Nominal kesepakatan harus bilangan bulat.")
    .min(0, "Nominal kesepakatan minimal Rp 0."),
  payment_status: partnerPaymentStatusSchema.default("unpaid"),
  notes: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
});

export const partnerUpdateSchema = z.object({
  school_or_partner_name: z
    .string()
    .trim()
    .min(2, "Nama sekolah/instansi minimal 2 karakter.")
    .max(160)
    .optional(),
  pic_name: z.string().trim().min(2).max(120).optional(),
  pic_phone: z
    .string()
    .trim()
    .transform(normalizeIndonesianPhone)
    .refine((v) => /^08\d{8,13}$/.test(v), "Nomor WhatsApp PIC tidak valid.")
    .optional(),
  ticket_quantity: z.coerce.number().int().min(1).optional(),
  agreed_amount: z.coerce.number().int().min(0).optional(),
  payment_status: partnerPaymentStatusSchema.optional(),
  notes: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
});

export const invitationCreateSchema = z.object({
  session_id: z.uuid({ error: "Sesi pertunjukan tidak valid." }),
  holder_name: z
    .string({ error: "Nama tamu undangan wajib diisi." })
    .trim()
    .min(2, "Nama tamu minimal 2 karakter.")
    .max(120),
  holder_institution: z
    .string({ error: "Instansi atau jabatan tamu wajib diisi." })
    .trim()
    .min(2, "Instansi/jabatan minimal 2 karakter.")
    .max(140),
});

// Validasi konten organisasi dan sinkronisasi

export const programCategorySchema = z.enum([
  "pentas-keliling",
  "resital",
  "sme",
  "bst",
  "lainnya",
]);

export const teamDimensionSchema = z.enum([
  "inti",
  "sastra",
  "musik",
  "pementasan",
  "jaringan",
]);

export const productionCreateSchema = z.object({
  title: z
    .string({ error: "Judul pementasan wajib diisi." })
    .trim()
    .min(2, "Judul minimal 2 karakter.")
    .max(160),
  slug: z
    .string({ error: "Slug URL wajib diisi." })
    .trim()
    .min(2)
    .max(160)
    .transform(slugifyText)
    .refine((v) => /^[a-z0-9-]+$/.test(v) && v.length >= 2, "Slug tidak valid."),
  year: z.coerce
    .number({ error: "Tahun pementasan wajib diisi." })
    .int()
    .min(1990, "Tahun minimal 1990.")
    .max(2100),
  program_category: programCategorySchema,
  synopsis: z.string().trim().max(6000).default(""),
  credits: z
    .record(z.string().trim().min(1), z.union([z.string(), z.array(z.string())]))
    .default({}),
  poster_url: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine(isValidNullableImageUrl, "URL poster tidak valid.")
    .transform((v) => (v ? v : null)),
  documentation_images: z.array(z.string().trim().min(1)).max(30).default([]),
  youtube_video_id: z
    .string()
    .trim()
    .max(40)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  is_featured: z.boolean().default(false),
});

export const productionUpdateSchema = productionCreateSchema.partial();

export const teamEntryTypeSchema = z.enum(["individual", "group"]);

export const teamMemberCreateSchema = z.object({
  name: z
    .string({ error: "Nama pengurus atau kelompok wajib diisi." })
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(120),
  role_title: z
    .string({ error: "Jabatan atau keterangan wajib diisi." })
    .trim()
    .min(2, "Jabatan minimal 2 karakter.")
    .max(140),
  dimension: teamDimensionSchema,
  entry_type: teamEntryTypeSchema.default("individual"),
  group_members: z
    .array(z.string().trim().min(1).max(120))
    .max(60, "Maksimal 60 nama anggota dalam satu foto kelompok.")
    .default([]),
  photo_url: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine(isValidNullableImageUrl, "URL foto tidak valid.")
    .transform((v) => (v ? v : null)),
  photo_focus_x: z.coerce.number().int().min(0).max(100).default(50),
  photo_focus_y: z.coerce.number().int().min(0).max(100).default(22),
  display_order: z.coerce.number().int().min(0).max(999).default(0),
  period_label: z
    .string()
    .trim()
    .min(4)
    .max(40)
    .default("2025/2026"),
});

export const teamMemberUpdateSchema = teamMemberCreateSchema.partial();

export const announcementCreateSchema = z.object({
  title: z
    .string({ error: "Judul pengumuman wajib diisi." })
    .trim()
    .min(3, "Judul minimal 3 karakter.")
    .max(200),
  summary: z
    .string({ error: "Ringkasan pengumuman wajib diisi." })
    .trim()
    .min(5, "Ringkasan minimal 5 karakter.")
    .max(400),
  body: z
    .string({ error: "Isi lengkap pengumuman wajib diisi." })
    .trim()
    .min(5, "Isi pengumuman minimal 5 karakter.")
    .max(8000),
  image_url: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine(isValidNullableImageUrl, "URL gambar tidak valid.")
    .transform((v) => (v ? v : null)),
  is_active: z.boolean().default(true),
});

export const announcementUpdateSchema = announcementCreateSchema.partial();

export const syncTargetSchema = z.object({
  target: z.enum(["bank-naskah", "youtube-playlists"]),
});

export const couponCreateSchema = z
  .object({
    code: z
      .string({ error: "Kode kupon wajib diisi." })
      .trim()
      .min(2, "Kode kupon minimal 2 karakter.")
      .max(32, "Kode kupon maksimal 32 karakter.")
      .regex(/^[A-Za-z0-9_-]+$/, "Kode kupon hanya boleh huruf, angka, tanda hubung (-), atau garis bawah (_).")
      .transform((v) => v.toUpperCase()),
    label: z
      .string({ error: "Label kupon wajib diisi." })
      .trim()
      .min(2, "Label kupon minimal 2 karakter.")
      .max(100, "Label kupon maksimal 100 karakter."),
    event_id: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    discount_type: z.enum(["fixed_price", "amount_off", "percent_off"]),
    discount_value: z.coerce
      .number({ error: "Nilai kupon harus berupa angka." })
      .int("Nilai kupon harus bilangan bulat.")
      .min(0, "Nilai kupon tidak boleh negatif.")
      .max(10_000_000, "Nilai kupon terlalu besar."),
    max_uses: z
      .union([z.literal(""), z.null(), z.undefined(), z.coerce.number().int().min(1).max(100000)])
      .transform((v) => (typeof v === "number" ? v : null)),
    is_active: z.boolean().default(true),
    expires_at: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? new Date(v).toISOString() : null)),
  })
  .refine(
    (data) => data.discount_type !== "percent_off" || data.discount_value <= 100,
    {
      message: "Potongan persen maksimal 100%.",
      path: ["discount_value"],
    }
  );

export const couponUpdateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(32)
      .regex(/^[A-Za-z0-9_-]+$/)
      .transform((v) => v.toUpperCase())
      .optional(),
    label: z.string().trim().min(2).max(100).optional(),
    event_id: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
    discount_type: z.enum(["fixed_price", "amount_off", "percent_off"]).optional(),
    discount_value: z.coerce.number().int().min(0).max(10_000_000).optional(),
    max_uses: z
      .union([z.literal(""), z.null(), z.undefined(), z.coerce.number().int().min(1).max(100000)])
      .optional()
      .transform((v) => (v === undefined ? undefined : typeof v === "number" ? v : null)),
    is_active: z.boolean().optional(),
    expires_at: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v && v.length > 0 ? new Date(v).toISOString() : null
      ),
  })
  .refine(
    (data) =>
      data.discount_type !== "percent_off" ||
      data.discount_value === undefined ||
      data.discount_value <= 100,
    {
      message: "Potongan persen maksimal 100%.",
      path: ["discount_value"],
    }
  );

// Visi, misi, dan periode kepengurusan

export const visionMissionUpdateSchema = z.object({
  organization_period: z
    .string({ error: "Periode kepengurusan wajib diisi." })
    .trim()
    .min(4, "Periode kepengurusan minimal 4 karakter (contoh: 2025/2026).")
    .max(40, "Periode kepengurusan maksimal 40 karakter."),
  vision_text: z
    .string({ error: "Visi organisasi wajib diisi." })
    .trim()
    .min(10, "Visi minimal 10 karakter.")
    .max(1500, "Visi maksimal 1500 karakter."),
  mission_items: z
    .array(
      z
        .string()
        .trim()
        .min(5, "Setiap poin misi minimal 5 karakter.")
        .max(600, "Setiap poin misi maksimal 600 karakter.")
    )
    .min(1, "Minimal harus ada 1 poin misi.")
    .max(15, "Maksimal 15 poin misi."),
});
