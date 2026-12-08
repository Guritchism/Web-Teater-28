-- ============================================================================
-- Migrasi 006: Dukungan Foto Kelompok / Bersama pada Kepengurusan
-- ============================================================================
-- Menambahkan opsi `entry_type` ('individual' untuk foto 1 orang / Ketua Dimensi,
-- 'group' untuk 1 foto berisi beberapa atau seluruh anggota) serta daftar nama
-- `group_members` (jsonb array) pada tabel `public.team_members`.

ALTER TABLE public.team_members
  ADD COLUMN IF NOT EXISTS entry_type text NOT NULL DEFAULT 'individual'
    CHECK (entry_type IN ('individual', 'group')),
  ADD COLUMN IF NOT EXISTS group_members jsonb NOT NULL DEFAULT '[]'::jsonb;
