# Website Resmi & Sistem Tiketing UKM Teater 28

Website resmi, arsip dokumentasi pementasan, pustaka naskah terbuka, dan sistem pemesanan tiket daring untuk **UKM Teater 28 Universitas Siliwangi** (Tasikmalaya). Dibangun dengan Next.js App Router, PostgreSQL melalui Supabase, integrasi Google Drive & YouTube Data API, serta pengiriman e-tiket berbasis SMTP.

## Daftar Isi

- [Fitur Utama](#fitur-utama)
- [Tech Stack](#tech-stack)
- [Prasyarat](#prasyarat)
- [Menjalankan Secara Lokal](#menjalankan-secara-lokal)
- [Variabel Lingkungan](#variabel-lingkungan)
- [Skema Database & Migrasi](#skema-database--migrasi)
- [Arsitektur & Peta Rute](#arsitektur--peta-rute)
- [Perintah Pengembangan](#perintah-pengembangan)
- [Panduan Deploy ke Vercel](#panduan-deploy-ke-vercel)
- [Penanganan Masalah Umum](#penanganan-masalah-umum)

---

## Fitur Utama

- **Profil Organisasi & Kepengurusan:** Halaman sejarah sejak 28 Oktober 1990, Visi & Misi yang dapat diubah dari panel admin, serta direktori kepengurusan per dimensi (foto potret individu maupun foto kelompok lengkap dengan titik fokus wajah).
- **Arsip Karya & Program Kerja:** Katalog dokumentasi Pentas Keliling, Bimbingan Studi Teater (BST), Siliwangi Monologue Event (SME), dan Ujian Resital, terhubung dengan playlist video YouTube resmi.
- **Bank Naskah Terbuka:** Sinkronisasi otomatis 4 folder PDF (`Naskah Monolog`, `Naskah Drama`, `Naskah Cerpen`, `Naskah Puisi`) dari Google Drive dengan pratinjau langsung dan unduhan tanpa login.
- **Pemesanan Tiket & Kupon Diskon:** Pemesanan berbasis sesi pertunjukan dengan batas waktu bayar 60 menit, kode transfer unik 3 digit anti-bentrok, dukungan kode kupon potongan/tarif pelajar (termasuk kupon gratis Rp 0), unggah bukti bayar terkompresi otomatis, dan pelacakan pesanan lewat Kode Booking + WhatsApp/Email.
- **Panel Panitia & Gate Scanner:** Verifikasi bukti transfer, kasir tunai OTS, alokasi rombongan sekolah (1 Master QR), pembuatan tiket tamu undangan VIP, pemindai QR kamera/manual untuk pintu masuk (`admin` dan `gate_officer`), pengelola konten website, serta ekspor laporan keuangan Excel (`.xlsx`) 4 sheet.

---

## Tech Stack

- **Framework:** Next.js `16.5.0` (App Router, `cacheComponents`, Turbopack), React `19.3.1`, TypeScript `5`
- **Styling & Tipografi:** Tailwind CSS `4`, font lokal Gambetta (serif display) dan Satoshi (sans + `tabular-nums`)
- **Database, Auth & Storage:** Supabase (PostgreSQL, Row Level Security, RPC atomik, Auth RBAC, private/public Storage buckets)
- **Validasi & Utilitas:** Zod `4`, `qrcode`, `html5-qrcode`, `xlsx` (SheetJS), `nodemailer`
- **Integrasi Eksternal:** Google Drive API v3, YouTube Data API v3, SMTP relay (mis. SMTP2GO / Gmail)
- **Target Hosting:** Vercel (Hobby atau Pro)

---

## Prasyarat

- Node.js `20` atau lebih baru dan `npm`
- Akun & proyek [Supabase](https://supabase.com) aktif
- API Key Google Cloud dengan **Google Drive API** dan **YouTube Data API v3** aktif
- Akun SMTP (opsional untuk pengembangan lokal; wajib di produksi agar email e-tiket terkirim otomatis)

---

## Menjalankan Secara Lokal

### 1. Kloning Repositori & Pasang Dependensi

```bash
git clone https://github.com/Guritchism/Web-Teater-28.git
cd Web-Teater-28
npm install
```

### 2. Konfigurasi Variabel Lingkungan

Salin berkas `.env.example` menjadi `.env.local`:

```bash
cp .env.example .env.local
```

Isi seluruh kunci Supabase, Google Drive, YouTube, dan SMTP pada `.env.local` (lihat tabel di bawah).

### 3. Terapkan Skema Database Supabase

Jalankan berkas migrasi SQL di folder `supabase/migrations/` secara berurutan melalui SQL Editor Supabase atau Supabase CLI (`001` sampai `008`), lalu buat minimal satu akun admin di **Supabase Auth** dan masukkan barisnya ke tabel `public.admin_users` dengan kolom `role = 'admin'`.

Pastikan bucket Storage berikut sudah dibuat:
- `public-assets` (publik, batas ukuran hingga `20 MB` untuk poster dan dokumentasi resolusi tinggi)
- `payment-proofs` (privat, maksimal `2 MB` untuk bukti transfer pembeli)

### 4. Jalankan Server Pengembangan

```bash
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) untuk halaman publik, atau [http://localhost:3000/admin](http://localhost:3000/admin) untuk panel panitia.

---

## Variabel Lingkungan

| Variabel | Wajib | Keterangan | Contoh |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SITE_URL` | Ya | URL utama situs untuk metadata & tautan e-tiket | `https://teater28.vercel.app` |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | URL proyek Supabase | `https://xxxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ya | Kunci publik (anon) Supabase | `eyJ...` |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya | Kunci server-side admin Supabase (jangan diekspos ke client) | `eyJ...` |
| `GOOGLE_DRIVE_API_KEY` | Ya | API key server untuk membaca katalog PDF Bank Naskah | `AIza...` |
| `GOOGLE_DRIVE_ROOT_FOLDER_ID` | Opsional | ID folder utama Google Drive Bank Naskah (fallback dari pengaturan admin) | `1WMvd...` |
| `YOUTUBE_API_KEY` | Ya | API key server untuk daftar video playlist | `AIza...` |
| `YOUTUBE_PLAYLIST_IDS` | Opsional | Daftar Playlist ID dipisahkan koma (fallback dari pengaturan admin) | `PLxxx,PLyyy` |
| `SMTP_HOST` | Opsional | Host server SMTP (mis. `mail.smtp2go.com` / `smtp.gmail.com`) | `mail.smtp2go.com` |
| `SMTP_PORT` | Opsional | Port SMTP (`587` TLS atau `465` SSL) | `587` |
| `SMTP_SECURE` | Opsional | `true` untuk port 465, `false` untuk 587 STARTTLS | `false` |
| `SMTP_USER` | Opsional | Username SMTP | `username-smtp` |
| `SMTP_PASS` | Opsional | Kata sandi atau API password SMTP | `secret-pass` |
| `EMAIL_FROM` / `SMTP_FROM` | Opsional | Alamat pengirim email e-tiket | `"UKM Teater 28 Unsil <ukmteater28@unsil.ac.id>"` |
| `CRON_SECRET` | Opsional | Token rahasia Bearer untuk cron harian 24 jam (`/api/cron/sync`) di Vercel | `acak-minimal-32-karakter` |

---

## Skema Database & Migrasi

Seluruh definisi tabel, RLS, constraint, indeks, dan fungsi PL/pgSQL tersimpan di `supabase/migrations/`:

1. `001_initial_schema.sql`: 12 tabel inti (`admin_users`, `app_settings`, `productions`, `team_members`, `announcements`, `events`, `event_sessions`, `ticket_tiers`, `bookings`, `partner_allocations`, `partner_checkin_logs`, `tickets`), kebijakan RLS, dan fungsi atomik (`expire_pending_bookings`, `create_public_booking`, `approve_booking`, `reject_or_cancel_booking`, `atomic_checkin_ticket`, `atomic_checkin_partner`).
2. `002_seed_initial_content.sql`: Data awal arsip karya, kepengurusan, dan pengaturan standar.
3. `003_harden_rpc_grants.sql`: Pengetatan hak eksekusi fungsi RPC mutasi.
4. `004_coupons_and_unified_ticketing.sql`: Tabel `ticket_coupons` dan penyederhanaan sistem kupon terpadu.
5. `005_vision_mission_settings.sql`: Kolom dinamis `organization_period`, `vision_text`, dan `mission_items` pada `app_settings`.
6. `006_team_member_group_photos.sql`: Dukungan entri foto kelompok anggota dimensi (`entry_type`, `group_members`).
7. `007_team_photo_focus.sql`: Koordinat titik fokus wajah (`photo_focus_x`, `photo_focus_y`).
8. `008_security_performance_hardening.sql`: Pembatasan eksekusi RPC ke `service_role`, optimasi RLS `admin_users`, dan indeks foreign key.

---

## Arsitektur & Peta Rute

```text
src/
├── app/
│   ├── page.tsx                    # Beranda (hero video, profil, program, YouTube)
│   ├── tentang/                    # Sejarah 1990, Visi & Misi, Kepengurusan
│   ├── program/ & program/[slug]/  # Direktori & detail program kerja
│   ├── karya/ & karya/[slug]/      # Arsip poster & dokumentasi pementasan
│   ├── bank-naskah/                # Katalog PDF Google Drive
│   ├── tiket/, event/[slug]/       # Jadwal & checkout tiket
│   ├── booking/[access_token]/     # Pembayaran, unggah bukti, & unduh e-tiket
│   ├── cek-tiket/                  # Pelacakan pesanan pembeli
│   ├── admin/                      # Panel panitia & gate scanner (RBAC)
│   └── api/                        # Endpoint publik & admin tervalidasi Zod
├── components/                     # Komponen layout, publik, tiketing & admin
├── data/                           # Konstanta identitas & program organisasi
├── lib/
│   ├── auth/                       # Penjaga sesi admin & gate_officer
│   ├── queries/                    # Query server-side publik, tiketing, admin, ekspor
│   ├── services/                   # Google Drive, YouTube, Nodemailer SMTP
│   ├── supabase/                   # Client anonim, SSR, & admin service role
│   ├── utils/                      # Format WIB/Rupiah, kompresi gambar, deteksi wajah, generator kartu QR
│   └── validations/                # Skema validasi input Zod
└── types/                          # Tipe TypeScript skema database
```

---

## Perintah Pengembangan

```bash
npm run dev      # Menjalankan server pengembangan Next.js + Turbopack
npm run lint     # Pemeriksaan aturan ESLint
npx tsc --noEmit # Pemeriksaan tipe TypeScript tanpa output kompilasi
npm run build    # Build produksi Next.js
npm run start    # Menjalankan hasil build produksi secara lokal
```

---

## Panduan Deploy ke Vercel

1. Hubungkan repositori GitHub ke proyek baru di [Vercel](https://vercel.com).
2. Masukkan seluruh Environment Variables dari `.env.local` di menu **Project Settings → Environment Variables**.
3. Pastikan `NEXT_PUBLIC_SITE_URL` diisi URL produksi Anda (misalnya `https://web-teater-28.vercel.app` atau domain kustom) agar tautan e-tiket, metadata OpenGraph, `robots.txt`, dan `sitemap.xml` mengarah ke alamat yang benar.
4. Tambahkan URL produksi Vercel ke **Authentication → URL Configuration** (`Site URL` & `Redirect URLs`) di Dashboard Supabase.
5. Jalankan deploy. Setelah aktif, sambungkan domain kustom kapan saja lewat **Project Settings → Domains** di Vercel.

---

## Penanganan Masalah Umum

- **Gambar eksternal gagal dimuat:** Pastikan domain host Supabase Anda sesuai dengan pola `**.supabase.co` di `next.config.ts` atau `NEXT_PUBLIC_SUPABASE_URL` sudah diset dengan protokol `https://`.
- **Bank Naskah atau YouTube tidak muncul:** Periksa `GOOGLE_DRIVE_API_KEY`, `YOUTUBE_API_KEY`, serta ID folder/playlist di menu `/admin/content` atau `/admin/settings`, lalu jalankan tombol sinkronisasi manual.
- **Email e-tiket berstatus `skipped_unconfigured`:** Variabel `SMTP_HOST`, `SMTP_USER`, dan `SMTP_PASS` belum diisi. Tiket tetap terbit normal di tautan `/booking/[access_token]`, dan pengiriman ulang email dapat dipicu setelah SMTP dikonfigurasi.
