-- ============================================================================
-- Website Resmi & Sistem Tiketing UKM Teater 28 Universitas Siliwangi
-- Migrasi 002: Seed Konten Awal (Kepengurusan 2025/2026 & 9 Pementasan Awal)
-- Bersifat idempoten: aman dijalankan berulang kali di Supabase SQL Editor.
-- ============================================================================

-- 1. Kepengurusan Periode Aktif 2025/2026
--    Pengurus Inti + 4 Dimensi (Sastra, Musik, Pementasan, Jaringan).
--    Anggota yang merangkap jabatan tetap dicatat di masing-masing dimensinya.
--    Foto menggunakan placeholder lokal bersih sampai foto resmi diunggah via admin.
INSERT INTO public.team_members (
  name,
  role_title,
  dimension,
  photo_url,
  display_order,
  period_label
)
SELECT
  v.name,
  v.role_title,
  v.dimension,
  v.photo_url,
  v.display_order,
  v.period_label
FROM (
  VALUES
    -- Pengurus Inti
    ('Raka Pratama', 'Ketua Umum', 'inti', '/images/placeholder-portrait.svg', 1, '2025/2026'),
    ('Nadia Kusuma', 'Sekretaris Umum', 'inti', '/images/placeholder-portrait.svg', 2, '2025/2026'),
    ('Fajar Nugraha', 'Bendahara Umum', 'inti', '/images/placeholder-portrait.svg', 3, '2025/2026'),
    ('Salsa Maulida', 'Kepala Bidang Rumah Tangga & Inventaris', 'inti', '/images/placeholder-portrait.svg', 4, '2025/2026'),

    -- Dimensi Sastra
    ('Alya Putri Rahmawati', 'Koordinator Dimensi Sastra', 'sastra', '/images/placeholder-portrait.svg', 1, '2025/2026'),
    ('Dimas Alifiansyah', 'Staf Kajian Dramaturgi & Bank Naskah', 'sastra', '/images/placeholder-portrait.svg', 2, '2025/2026'),
    ('Tania Azzahra', 'Staf Penulisan & Kurasi Sastra', 'sastra', '/images/placeholder-portrait.svg', 3, '2025/2026'),

    -- Dimensi Musik
    ('Bima Sakti', 'Koordinator Dimensi Musik', 'musik', '/images/placeholder-portrait.svg', 1, '2025/2026'),
    ('Naufal Hakim', 'Staf Komposisi & Ilustrasi Panggung', 'musik', '/images/placeholder-portrait.svg', 2, '2025/2026'),
    ('Citra Kirana', 'Staf Eksplorasi Vokal & Akustik', 'musik', '/images/placeholder-portrait.svg', 3, '2025/2026'),

    -- Dimensi Pementasan (menyertakan anggota rangkap dari Inti & Sastra)
    ('Raka Pratama', 'Sutradara & Penata Laku', 'pementasan', '/images/placeholder-portrait.svg', 1, '2025/2026'),
    ('Ilham Maulana', 'Koordinator Dimensi Pementasan', 'pementasan', '/images/placeholder-portrait.svg', 2, '2025/2026'),
    ('Dimas Alifiansyah', 'Aktor & Penata Artistik', 'pementasan', '/images/placeholder-portrait.svg', 3, '2025/2026'),
    ('Rani Oktaviani', 'Staf Tata Cahaya & Manajemen Panggung', 'pementasan', '/images/placeholder-portrait.svg', 4, '2025/2026'),

    -- Dimensi Jaringan
    ('Gilang Ramadhan', 'Koordinator Dimensi Jaringan', 'jaringan', '/images/placeholder-portrait.svg', 1, '2025/2026'),
    ('Nadia Kusuma', 'Humas & Relasi Antar-Lembaga', 'jaringan', '/images/placeholder-portrait.svg', 2, '2025/2026'),
    ('Sinta Dewi', 'Staf Kerja Sama Sekolah & Publikasi Media', 'jaringan', '/images/placeholder-portrait.svg', 3, '2025/2026')
) AS v(name, role_title, dimension, photo_url, display_order, period_label)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.team_members t
  WHERE t.name = v.name
    AND t.dimension = v.dimension
    AND t.period_label = v.period_label
);

-- 2. Arsip Pementasan Awal (9 Pementasan: 6 Pentas Keliling 2020–2025 + 3 Resital 2023–2025)
INSERT INTO public.productions (
  title,
  slug,
  year,
  program_category,
  synopsis,
  credits,
  poster_url,
  documentation_images,
  youtube_video_id,
  is_featured
)
VALUES
  (
    'Tamu Istimewa',
    'tamu-istimewa-2020',
    2020,
    'pentas-keliling',
    'Sebuah rumah sederhana mendadak gaduh ketika kabar kedatangan tamu kehormatan menyebar ke seluruh penjuru lingkungan. Di balik persiapan yang penuh kepura-puraan, relasi antarpenghuni rumah justru tersingkap—mempertanyakan arti martabat, kehormatan, dan ketulusan manusia.',
    '{"sutradara":"Tim Artistik Teater 28","penulis_naskah":"Arsip Lakon Pentas Keliling","pimpinan_produksi":"Pengurus Periode 2020","penata_musik":"Dimensi Musik Teater 28"}'::jsonb,
    '/images/hero-dokumentasi.jpg',
    '["/images/hero-dokumentasi.jpg"]'::jsonb,
    NULL,
    false
  ),
  (
    'Jenapati',
    'jenapati-2021',
    2021,
    'pentas-keliling',
    'Menelusuri pergulatan batin seorang tokoh di tengah pusaran kekuasaan, kesetiaan, dan ingatan sejarah yang dibungkam. Lakon ini memadukan gerak tubuh panggung dengan irama bunyi sebagai metafora atas luka kolektif yang menuntut pengakuan.',
    '{"sutradara":"Tim Artistik Teater 28","penulis_naskah":"Naskah Produksi Teater 28","pimpinan_produksi":"Pengurus Periode 2021","penata_musik":"Dimensi Musik Teater 28"}'::jsonb,
    '/images/hero-dokumentasi.jpg',
    '["/images/hero-dokumentasi.jpg"]'::jsonb,
    NULL,
    false
  ),
  (
    'Lysistrata',
    'lysistrata-2022',
    2022,
    'pentas-keliling',
    'Adaptasi komedi satir klasik Aristophanes yang dibaca ulang dengan napas teater kampus kontemporer. Ketika perang berlarut-larut merampas ketenteraman rumah tangga, para perempuan bersatu menghentikan pertikaian melalui perlawanan yang cerdas, jenaka, dan menggigit.',
    '{"sutradara":"Tim Artistik Teater 28","penulis_naskah":"Aristophanes (Adaptasi Teater 28)","pimpinan_produksi":"Pengurus Periode 2022","penata_artistik":"Dimensi Pementasan Teater 28"}'::jsonb,
    '/images/hero-dokumentasi.jpg',
    '["/images/hero-dokumentasi.jpg"]'::jsonb,
    NULL,
    false
  ),
  (
    'Lakon yang Ditulis Kemudian',
    'lakon-yang-ditulis-kemudian-2023',
    2023,
    'pentas-keliling',
    'Para aktor dan seorang penulis terjebak di ruang latihan yang menolak selesai. Setiap adegan yang dicoba selalu memicu pertikaian antara kenyataan pribadi dan naskah yang hendak dipentaskan—menjadikan panggung sebagai cermin proses kreatif itu sendiri.',
    '{"sutradara":"Tim Artistik Teater 28","penulis_naskah":"Dimensi Sastra Teater 28","pimpinan_produksi":"Pengurus Periode 2023","penata_musik":"Dimensi Musik Teater 28"}'::jsonb,
    '/images/hero-dokumentasi.jpg',
    '["/images/hero-dokumentasi.jpg"]'::jsonb,
    NULL,
    false
  ),
  (
    'Laa Tagdhob',
    'laa-tagdhob-2024',
    2024,
    'pentas-keliling',
    'Terinspirasi dari pesan menahan amarah di tengah hiruk-pikuk dunia yang mudah tersulut kebencian. Pertunjukan ini mengikuti perjalanan tokoh-tokoh pinggiran yang berjuang berdamai dengan dendam, kegelisahan ekonomi, dan rapuhnya empati sosial.',
    '{"sutradara":"Tim Artistik Teater 28","penulis_naskah":"Naskah Produksi Teater 28","pimpinan_produksi":"Pengurus Periode 2024","penata_musik":"Dimensi Musik Teater 28"}'::jsonb,
    '/images/hero-dokumentasi.jpg',
    '["/images/hero-dokumentasi.jpg"]'::jsonb,
    NULL,
    false
  ),
  (
    'Arah Menuju Temaram',
    'arah-menuju-temaram-2025',
    2025,
    'pentas-keliling',
    'Di antara senja yang lambat padam dan ingatan yang enggan pulang, sekelompok manusia berdiri di persimpangan kehilangan dan harapan. Arah Menuju Temaram merangkai permainan cahaya minim, komposisi bunyi intim, serta keaktoran lirih dalam perjalanan Pentas Keliling 2025.',
    '{"sutradara":"Tim Artistik Teater 28","penulis_naskah":"Dimensi Sastra Teater 28","pimpinan_produksi":"Pengurus Periode 2025/2026","penata_musik":"Dimensi Musik Teater 28"}'::jsonb,
    '/images/hero-dokumentasi.jpg',
    '["/images/hero-dokumentasi.jpg"]'::jsonb,
    NULL,
    true
  ),
  (
    'Pertempuran Perempuan',
    'pertempuran-perempuan-2023',
    2023,
    'resital',
    'Resital teater tubuh dan monolog berlapis yang mengangkat suara-suara sunyi perempuan dalam menghadapi tekanan norma, ketakutan, dan ruang hidup yang menyempit. Dihadirkan dalam komposisi panggung intim dengan penekanan pada napas, ritme, dan gestur.',
    '{"sutradara":"Tim Resital Teater 28","penulis_naskah":"Kurasi Resital 2023","pimpinan_produksi":"Dimensi Pementasan","penata_musik":"Dimensi Musik Teater 28"}'::jsonb,
    '/images/hero-dokumentasi.jpg',
    '["/images/hero-dokumentasi.jpg"]'::jsonb,
    NULL,
    false
  ),
  (
    'SUTTT!!!',
    'suttt-2024',
    2024,
    'resital',
    'Eksperimen panggung tentang kebisingan informasi dan bagaimana bisikan menjadi bentuk perlawanan baru. Resital SUTTT!!! mengolah suara mulut, perkusi benda sehari-hari, serta ketegangan ruang gelap untuk menguji batas kepekaan pendengaran penonton.',
    '{"sutradara":"Tim Resital Teater 28","penulis_naskah":"Laboratorium Resital 2024","pimpinan_produksi":"Dimensi Pementasan","penata_musik":"Dimensi Musik Teater 28"}'::jsonb,
    '/images/hero-dokumentasi.jpg',
    '["/images/hero-dokumentasi.jpg"]'::jsonb,
    NULL,
    false
  ),
  (
    'SOLMERA',
    'solmera-2025',
    2025,
    'resital',
    'Karya resital tahun 2025 yang mempertemukan eksplorasi gerak, tata cahaya kontras, dan lanskap suara eksperimental. SOLMERA membaca ulang keterasingan generasi muda di tengah kota yang terus berpacu namun kehilangan ruang hening.',
    '{"sutradara":"Tim Resital Teater 28","penulis_naskah":"Laboratorium Resital 2025","pimpinan_produksi":"Dimensi Pementasan","penata_musik":"Dimensi Musik Teater 28"}'::jsonb,
    '/images/hero-dokumentasi.jpg',
    '["/images/hero-dokumentasi.jpg"]'::jsonb,
    NULL,
    true
  )
ON CONFLICT (slug) DO UPDATE
SET
  title = EXCLUDED.title,
  year = EXCLUDED.year,
  program_category = EXCLUDED.program_category,
  synopsis = EXCLUDED.synopsis,
  credits = EXCLUDED.credits,
  poster_url = EXCLUDED.poster_url,
  documentation_images = EXCLUDED.documentation_images,
  is_featured = EXCLUDED.is_featured;
