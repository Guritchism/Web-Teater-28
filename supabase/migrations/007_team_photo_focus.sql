-- ============================================================================
-- Migrasi 007: Titik Fokus Wajah Otomatis (Smart Framing) untuk Kepengurusan
-- ============================================================================
-- Menyimpan koordinat titik fokus (0..100%) hasil deteksi wajah otomatis
-- maupun penyesuaian klik manual admin agar `object-position` pas di wajah.

ALTER TABLE public.team_members
  ADD COLUMN IF NOT EXISTS photo_focus_x smallint NOT NULL DEFAULT 50
    CHECK (photo_focus_x BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS photo_focus_y smallint NOT NULL DEFAULT 22
    CHECK (photo_focus_y BETWEEN 0 AND 100);
