-- ============================================================================
-- Migrasi 005: Pengaturan Visi, Misi & Periode Kepengurusan Dinamis
-- ============================================================================
-- Menyimpan Visi, Misi, dan Periode Kepengurusan aktif pada tabel singleton
-- `public.app_settings` (id = 1) sehingga admin dapat memperbaruinya setiap
-- pergantian periode kepengurusan tanpa mengubah kode.

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS organization_period text NOT NULL DEFAULT '2025/2026',
  ADD COLUMN IF NOT EXISTS vision_text text NOT NULL DEFAULT 'Terwujudnya UKM Teater 28 sebagai miniatur masyarakat seni yang inovatif, berdampak dan berkelanjutan.',
  ADD COLUMN IF NOT EXISTS mission_items jsonb NOT NULL DEFAULT '[
    "Mengembangkan kreativitas dan inovasi yang berdampak positif bagi masyarakat serta mendukung pelestarian budaya.",
    "Menciptakan lingkungan yang inklusif, kolaboratif, dan mendorong keberlanjutan karya seni yang berkualitas."
  ]'::jsonb;

-- Pastikan baris singleton id = 1 memiliki data awal yang terisi rapi
UPDATE public.app_settings
SET
  organization_period = COALESCE(NULLIF(trim(organization_period), ''), '2025/2026'),
  vision_text = COALESCE(
    NULLIF(trim(vision_text), ''),
    'Terwujudnya UKM Teater 28 sebagai miniatur masyarakat seni yang inovatif, berdampak dan berkelanjutan.'
  ),
  mission_items = CASE
    WHEN mission_items IS NULL OR jsonb_typeof(mission_items) <> 'array' OR jsonb_array_length(mission_items) = 0
    THEN '[
      "Mengembangkan kreativitas dan inovasi yang berdampak positif bagi masyarakat serta mendukung pelestarian budaya.",
      "Menciptakan lingkungan yang inklusif, kolaboratif, dan mendorong keberlanjutan karya seni yang berkualitas."
    ]'::jsonb
    ELSE mission_items
  END
WHERE id = 1;
