-- ============================================================================
-- Website Resmi & Sistem Tiketing UKM Teater 28 Universitas Siliwangi
-- Migrasi 001: Skema Inti, Constraint, Indeks, RLS, Storage & 6 RPC Atomik
-- Kompatibel langsung dengan Supabase SQL Editor (PostgreSQL 15+)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABEL INTI (12 TABEL)
-- ============================================================================

-- 1.1 Akses & Pengaturan
CREATE TABLE IF NOT EXISTS public.admin_users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'gate_officer')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.app_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  bank_name text NOT NULL DEFAULT '',
  account_number text NOT NULL DEFAULT '',
  account_holder text NOT NULL DEFAULT 'UKM Teater 28 Universitas Siliwangi',
  qris_image_url text,
  join_cta_label text NOT NULL DEFAULT 'Mari Bergabung!',
  join_cta_url text NOT NULL DEFAULT 'https://wa.me/6287775240918',
  join_cta_description text NOT NULL DEFAULT 'Terbuka bagi mahasiswa Universitas Siliwangi yang ingin berproses dan berkarya bersama UKM Teater 28.',
  drive_root_folder_id text,
  youtube_playlist_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 1.2 Konten & Arsip (productions dibuat sebelum events karena FK production_id)
CREATE TABLE IF NOT EXISTS public.productions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  year integer NOT NULL CHECK (year >= 1990 AND year <= 2100),
  program_category text NOT NULL CHECK (
    program_category IN ('pentas-keliling', 'resital', 'sme', 'bst', 'lainnya')
  ),
  synopsis text NOT NULL DEFAULT '',
  credits jsonb NOT NULL DEFAULT '{}'::jsonb,
  poster_url text,
  documentation_images jsonb NOT NULL DEFAULT '[]'::jsonb,
  youtube_video_id text,
  is_featured boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  role_title text NOT NULL,
  dimension text NOT NULL CHECK (
    dimension IN ('inti', 'sastra', 'musik', 'pementasan', 'jaringan')
  ),
  photo_url text,
  display_order integer NOT NULL DEFAULT 0,
  period_label text NOT NULL DEFAULT '2025/2026',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  summary text NOT NULL,
  body text NOT NULL,
  image_url text,
  published_at timestamptz NOT NULL DEFAULT now(),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.3 Tiketing & Gate
CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  synopsis text NOT NULL DEFAULT '',
  director text NOT NULL DEFAULT '',
  poster_url text,
  venue text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'closed')),
  production_id uuid REFERENCES public.productions(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.event_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  session_name text NOT NULL,
  session_datetime timestamptz NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ticket_tiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.event_sessions(id) ON DELETE CASCADE,
  name text NOT NULL,
  price integer NOT NULL CHECK (price >= 0),
  quota integer NOT NULL CHECK (quota >= 0),
  reserved_count integer NOT NULL DEFAULT 0 CHECK (reserved_count >= 0),
  sold_count integer NOT NULL DEFAULT 0 CHECK (sold_count >= 0),
  partner_count integer NOT NULL DEFAULT 0 CHECK (partner_count >= 0),
  is_open boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ticket_tiers_quota_non_negative
    CHECK (quota - (reserved_count + sold_count + partner_count) >= 0)
);

CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code text NOT NULL UNIQUE,
  access_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.event_sessions(id) ON DELETE RESTRICT,
  tier_id uuid NOT NULL REFERENCES public.ticket_tiers(id) ON DELETE RESTRICT,
  channel text NOT NULL DEFAULT 'public' CHECK (channel IN ('public', 'ots')),
  quantity integer NOT NULL CHECK (quantity >= 1 AND quantity <= 5),
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_email text NOT NULL,
  institution text NOT NULL DEFAULT '',
  attendee_names jsonb NOT NULL DEFAULT '[]'::jsonb,
  unique_code integer NOT NULL DEFAULT 0 CHECK (unique_code >= 0 AND unique_code <= 999),
  total_amount integer NOT NULL CHECK (total_amount >= 0),
  payment_proof_path text,
  rejection_reason text,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'waiting_verification', 'rejected', 'paid', 'expired', 'cancelled')
  ),
  expires_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.partner_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_code text NOT NULL UNIQUE,
  session_id uuid NOT NULL REFERENCES public.event_sessions(id) ON DELETE RESTRICT,
  tier_id uuid NOT NULL REFERENCES public.ticket_tiers(id) ON DELETE RESTRICT,
  school_or_partner_name text NOT NULL,
  pic_name text NOT NULL,
  pic_phone text NOT NULL,
  ticket_quantity integer NOT NULL CHECK (ticket_quantity >= 1),
  checked_in_count integer NOT NULL DEFAULT 0 CHECK (checked_in_count >= 0),
  agreed_amount integer NOT NULL DEFAULT 0 CHECK (agreed_amount >= 0),
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'dp', 'paid')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT partner_allocations_checkin_lte_qty
    CHECK (checked_in_count <= ticket_quantity)
);

CREATE TABLE IF NOT EXISTS public.partner_checkin_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_allocation_id uuid NOT NULL REFERENCES public.partner_allocations(id) ON DELETE CASCADE,
  quantity_entered integer NOT NULL CHECK (quantity_entered >= 1),
  scanned_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  checked_in_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code text NOT NULL UNIQUE,
  session_id uuid NOT NULL REFERENCES public.event_sessions(id) ON DELETE RESTRICT,
  tier_id uuid REFERENCES public.ticket_tiers(id) ON DELETE SET NULL,
  source_type text NOT NULL CHECK (source_type IN ('public', 'ots', 'invitation')),
  booking_id uuid REFERENCES public.bookings(id) ON DELETE CASCADE,
  holder_name text NOT NULL,
  holder_institution text NOT NULL DEFAULT '',
  is_checked_in boolean NOT NULL DEFAULT false,
  checked_in_at timestamptz,
  scanned_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Baris default singleton app_settings
INSERT INTO public.app_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 2. INDEKS PERFORMA & ANTI-BENTROK
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_events_status ON public.events (status);
CREATE INDEX IF NOT EXISTS idx_event_sessions_event_id ON public.event_sessions (event_id);
CREATE INDEX IF NOT EXISTS idx_event_sessions_datetime ON public.event_sessions (session_datetime);
CREATE INDEX IF NOT EXISTS idx_ticket_tiers_session_id ON public.ticket_tiers (session_id);

-- Indeks untuk lazy expiration dan manajemen pesanan admin
CREATE INDEX IF NOT EXISTS idx_bookings_status_expires_at
  ON public.bookings (status, expires_at)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_bookings_session_id ON public.bookings (session_id);
CREATE INDEX IF NOT EXISTS idx_bookings_tier_id ON public.bookings (tier_id);
CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON public.bookings (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_lookup_phone ON public.bookings (booking_code, customer_phone);
CREATE INDEX IF NOT EXISTS idx_bookings_lookup_email ON public.bookings (booking_code, lower(customer_email));

-- Partial unique index: menjamin nominal transfer + kode unik 3 digit tidak pernah bentrok
-- di antara transaksi publik yang masih aktif (pending / waiting_verification / rejected).
CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_active_total_amount_unique
  ON public.bookings (total_amount)
  WHERE channel = 'public' AND status IN ('pending', 'waiting_verification', 'rejected');

CREATE INDEX IF NOT EXISTS idx_partner_allocations_session_id ON public.partner_allocations (session_id);
CREATE INDEX IF NOT EXISTS idx_partner_allocations_tier_id ON public.partner_allocations (tier_id);
CREATE INDEX IF NOT EXISTS idx_partner_checkin_logs_allocation_id
  ON public.partner_checkin_logs (partner_allocation_id, checked_in_at DESC);

CREATE INDEX IF NOT EXISTS idx_tickets_session_id ON public.tickets (session_id);
CREATE INDEX IF NOT EXISTS idx_tickets_booking_id ON public.tickets (booking_id);
CREATE INDEX IF NOT EXISTS idx_tickets_checked_in ON public.tickets (session_id, is_checked_in);

CREATE INDEX IF NOT EXISTS idx_productions_category_year ON public.productions (program_category, year DESC);
CREATE INDEX IF NOT EXISTS idx_productions_featured ON public.productions (is_featured) WHERE is_featured = true;
CREATE INDEX IF NOT EXISTS idx_team_members_period_dim ON public.team_members (period_label, dimension, display_order);
CREATE INDEX IF NOT EXISTS idx_announcements_active_published
  ON public.announcements (published_at DESC)
  WHERE is_active = true;

-- ============================================================================
-- 3. HELPER RBAC & ROW LEVEL SECURITY (RLS)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.admin_users WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.get_current_user_role() = 'admin', false);
$$;

CREATE OR REPLACE FUNCTION public.is_gate_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.get_current_user_role() IN ('admin', 'gate_officer'), false);
$$;

-- Aktifkan RLS di seluruh 12 tabel
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.productions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_checkin_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;

-- 3.1 admin_users
DROP POLICY IF EXISTS "admin_users_self_read" ON public.admin_users;
CREATE POLICY "admin_users_self_read"
  ON public.admin_users FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "admin_users_admin_all" ON public.admin_users;
CREATE POLICY "admin_users_admin_all"
  ON public.admin_users FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.2 app_settings (publik hanya baca info rekening/QRIS & tautan CTA; admin akses penuh)
DROP POLICY IF EXISTS "app_settings_public_read" ON public.app_settings;
CREATE POLICY "app_settings_public_read"
  ON public.app_settings FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "app_settings_admin_write" ON public.app_settings;
CREATE POLICY "app_settings_admin_write"
  ON public.app_settings FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.3 productions
DROP POLICY IF EXISTS "productions_public_read" ON public.productions;
CREATE POLICY "productions_public_read"
  ON public.productions FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "productions_admin_all" ON public.productions;
CREATE POLICY "productions_admin_all"
  ON public.productions FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.4 team_members
DROP POLICY IF EXISTS "team_members_public_read" ON public.team_members;
CREATE POLICY "team_members_public_read"
  ON public.team_members FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "team_members_admin_all" ON public.team_members;
CREATE POLICY "team_members_admin_all"
  ON public.team_members FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.5 announcements (publik hanya baca pengumuman aktif)
DROP POLICY IF EXISTS "announcements_public_read_active" ON public.announcements;
CREATE POLICY "announcements_public_read_active"
  ON public.announcements FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "announcements_admin_all" ON public.announcements;
CREATE POLICY "announcements_admin_all"
  ON public.announcements FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.6 events (publik hanya baca event published / closed; draft khusus admin)
DROP POLICY IF EXISTS "events_public_read_published" ON public.events;
CREATE POLICY "events_public_read_published"
  ON public.events FOR SELECT
  TO anon, authenticated
  USING (status IN ('published', 'closed') OR public.is_admin());

DROP POLICY IF EXISTS "events_admin_all" ON public.events;
CREATE POLICY "events_admin_all"
  ON public.events FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.7 event_sessions
DROP POLICY IF EXISTS "event_sessions_public_read" ON public.event_sessions;
CREATE POLICY "event_sessions_public_read"
  ON public.event_sessions FOR SELECT
  TO anon, authenticated
  USING (
    public.is_gate_staff()
    OR EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_sessions.event_id
        AND e.status IN ('published', 'closed')
    )
  );

DROP POLICY IF EXISTS "event_sessions_admin_all" ON public.event_sessions;
CREATE POLICY "event_sessions_admin_all"
  ON public.event_sessions FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.8 ticket_tiers
DROP POLICY IF EXISTS "ticket_tiers_public_read" ON public.ticket_tiers;
CREATE POLICY "ticket_tiers_public_read"
  ON public.ticket_tiers FOR SELECT
  TO anon, authenticated
  USING (
    public.is_gate_staff()
    OR EXISTS (
      SELECT 1
      FROM public.event_sessions s
      JOIN public.events e ON e.id = s.event_id
      WHERE s.id = ticket_tiers.session_id
        AND e.status IN ('published', 'closed')
    )
  );

DROP POLICY IF EXISTS "ticket_tiers_admin_all" ON public.ticket_tiers;
CREATE POLICY "ticket_tiers_admin_all"
  ON public.ticket_tiers FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.9 bookings (TIDAK ada akses langsung publik; hanya admin; akses publik via server/RPC tervalidasi)
DROP POLICY IF EXISTS "bookings_admin_all" ON public.bookings;
CREATE POLICY "bookings_admin_all"
  ON public.bookings FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.10 partner_allocations (admin akses penuh; gate_officer hanya baca untuk scanner)
DROP POLICY IF EXISTS "partner_allocations_gate_read" ON public.partner_allocations;
CREATE POLICY "partner_allocations_gate_read"
  ON public.partner_allocations FOR SELECT
  TO authenticated
  USING (public.is_gate_staff());

DROP POLICY IF EXISTS "partner_allocations_admin_all" ON public.partner_allocations;
CREATE POLICY "partner_allocations_admin_all"
  ON public.partner_allocations FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.11 partner_checkin_logs (admin penuh; gate_officer hanya baca, insert melalui RPC atomik)
DROP POLICY IF EXISTS "partner_checkin_logs_gate_read" ON public.partner_checkin_logs;
CREATE POLICY "partner_checkin_logs_gate_read"
  ON public.partner_checkin_logs FOR SELECT
  TO authenticated
  USING (public.is_gate_staff());

DROP POLICY IF EXISTS "partner_checkin_logs_admin_all" ON public.partner_checkin_logs;
CREATE POLICY "partner_checkin_logs_admin_all"
  ON public.partner_checkin_logs FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3.12 tickets (admin penuh; gate_officer hanya baca, check-in melalui RPC atomik)
DROP POLICY IF EXISTS "tickets_gate_read" ON public.tickets;
CREATE POLICY "tickets_gate_read"
  ON public.tickets FOR SELECT
  TO authenticated
  USING (public.is_gate_staff());

DROP POLICY IF EXISTS "tickets_admin_all" ON public.tickets;
CREATE POLICY "tickets_admin_all"
  ON public.tickets FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 4. STORAGE BUCKETS & KEBIJAKAN STORAGE
-- ============================================================================

-- Bucket publik: poster, QRIS, foto pengurus, dokumentasi pementasan
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'public-assets',
  'public-assets',
  true,
  5242880, -- 5 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Bucket privat: bukti transfer penonton (maks 2 MB, diakses via signed URL admin)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-proofs',
  'payment-proofs',
  false,
  2097152, -- 2 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS: public-assets
DROP POLICY IF EXISTS "public_assets_public_read" ON storage.objects;
CREATE POLICY "public_assets_public_read"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'public-assets');

DROP POLICY IF EXISTS "public_assets_admin_insert" ON storage.objects;
CREATE POLICY "public_assets_admin_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'public-assets' AND public.is_admin());

DROP POLICY IF EXISTS "public_assets_admin_update" ON storage.objects;
CREATE POLICY "public_assets_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'public-assets' AND public.is_admin())
  WITH CHECK (bucket_id = 'public-assets' AND public.is_admin());

DROP POLICY IF EXISTS "public_assets_admin_delete" ON storage.objects;
CREATE POLICY "public_assets_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'public-assets' AND public.is_admin());

-- Storage RLS: payment-proofs (privat penuh; hanya admin / server-side service role)
DROP POLICY IF EXISTS "payment_proofs_admin_all" ON storage.objects;
CREATE POLICY "payment_proofs_admin_all"
  ON storage.objects FOR ALL
  TO authenticated
  USING (bucket_id = 'payment-proofs' AND public.is_admin())
  WITH CHECK (bucket_id = 'payment-proofs' AND public.is_admin());

-- ============================================================================
-- 5. ENAM FUNGSI RPC POSTGRESQL ATOMIK (ROW-LEVEL LOCKING / FOR UPDATE)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- RPC 1: expire_pending_bookings()
-- Menghanguskan pesanan berstatus 'pending' yang melewati expires_at dan
-- mengembalikan reserved_count ke ticket_tiers secara atomik.
-- Pesanan 'waiting_verification' tidak pernah dihanguskan otomatis.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.expire_pending_bookings()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_expired_count integer := 0;
  v_rec record;
BEGIN
  CREATE TEMP TABLE IF NOT EXISTS _tmp_expired_tiers (
    tier_id uuid,
    booking_count integer,
    released_qty integer
  ) ON COMMIT DROP;

  TRUNCATE _tmp_expired_tiers;

  WITH target_bookings AS (
    SELECT id, tier_id, quantity
    FROM public.bookings
    WHERE status = 'pending'
      AND expires_at IS NOT NULL
      AND expires_at < now()
    FOR UPDATE SKIP LOCKED
  ),
  updated_bookings AS (
    UPDATE public.bookings b
    SET status = 'expired'
    FROM target_bookings t
    WHERE b.id = t.id
    RETURNING t.tier_id, t.quantity
  )
  INSERT INTO _tmp_expired_tiers (tier_id, booking_count, released_qty)
  SELECT tier_id, COUNT(*)::integer, SUM(quantity)::integer
  FROM updated_bookings
  GROUP BY tier_id;

  SELECT COALESCE(SUM(booking_count), 0)::integer
  INTO v_expired_count
  FROM _tmp_expired_tiers;

  -- Kunci baris ticket_tiers secara terurut (ORDER BY tier_id) untuk mencegah deadlock
  FOR v_rec IN
    SELECT tier_id, released_qty
    FROM _tmp_expired_tiers
    ORDER BY tier_id
  LOOP
    PERFORM 1 FROM public.ticket_tiers WHERE id = v_rec.tier_id FOR UPDATE;
    UPDATE public.ticket_tiers
    SET reserved_count = GREATEST(0, reserved_count - v_rec.released_qty)
    WHERE id = v_rec.tier_id;
  END LOOP;

  RETURN v_expired_count;
END;
$$;

-- ----------------------------------------------------------------------------
-- RPC 2: create_public_booking(...)
-- Mengunci kuota 1 jam (60 menit), mengalokasikan kode unik 3 digit anti-bentrok,
-- dan menerbitkan booking_code serta access_token secara atomik.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_public_booking(
  p_session_id uuid,
  p_tier_id uuid,
  p_quantity integer,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_institution text DEFAULT '',
  p_attendee_names jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tier record;
  v_remaining integer;
  v_base_amount integer;
  v_unique_code integer;
  v_total_amount integer;
  v_booking_code text;
  v_booking record;
  v_attendees jsonb := '[]'::jsonb;
  v_name_item text;
  v_i integer;
  v_attempt integer;
BEGIN
  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 5 THEN
    RAISE EXCEPTION 'INVALID_QUANTITY: Jumlah tiket harus antara 1 sampai 5.' USING ERRCODE = 'P0001';
  END IF;

  IF trim(COALESCE(p_customer_name, '')) = ''
     OR trim(COALESCE(p_customer_phone, '')) = ''
     OR trim(COALESCE(p_customer_email, '')) = '' THEN
    RAISE EXCEPTION 'INVALID_CUSTOMER: Nama, No. WhatsApp, dan Email wajib diisi.' USING ERRCODE = 'P0001';
  END IF;

  -- Lepaskan dulu pesanan pending yang sudah kedaluwarsa
  PERFORM public.expire_pending_bookings();

  -- Kunci baris tier & validasi status event/sesi/kategori
  SELECT
    t.id,
    t.session_id,
    t.name,
    t.price,
    t.quota,
    t.reserved_count,
    t.sold_count,
    t.partner_count,
    t.is_open,
    s.is_active AS session_active,
    e.status AS event_status
  INTO v_tier
  FROM public.ticket_tiers t
  JOIN public.event_sessions s ON s.id = t.session_id
  JOIN public.events e ON e.id = s.event_id
  WHERE t.id = p_tier_id
  FOR UPDATE OF t;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TIER_NOT_FOUND: Kategori tiket tidak ditemukan.' USING ERRCODE = 'P0001';
  END IF;

  IF v_tier.session_id <> p_session_id THEN
    RAISE EXCEPTION 'SESSION_MISMATCH: Kategori tiket tidak sesuai dengan sesi yang dipilih.' USING ERRCODE = 'P0001';
  END IF;

  IF v_tier.event_status <> 'published' OR NOT v_tier.session_active THEN
    RAISE EXCEPTION 'EVENT_CLOSED: Pementasan atau sesi tidak sedang membuka penjualan.' USING ERRCODE = 'P0001';
  END IF;

  IF NOT v_tier.is_open THEN
    RAISE EXCEPTION 'TIER_CLOSED: Kategori tiket sedang ditutup.' USING ERRCODE = 'P0001';
  END IF;

  v_remaining := v_tier.quota - (v_tier.reserved_count + v_tier.sold_count + v_tier.partner_count);
  IF v_remaining < p_quantity THEN
    RAISE EXCEPTION 'INSUFFICIENT_QUOTA: Sisa kuota tidak mencukupi (tersisa %).', v_remaining USING ERRCODE = 'P0001';
  END IF;

  v_base_amount := v_tier.price * p_quantity;

  -- Advisory transaction lock berdasarkan nominal dasar agar alokasi kode unik 3 digit
  -- bebas race condition pada permintaan paralel untuk harga yang sama.
  PERFORM pg_advisory_xact_lock(hashtext('teater28_unique_code_' || v_base_amount::text));

  -- Pilih kode unik 1..999 secara acak yang belum dipakai transaksi aktif lain
  SELECT gs.code
  INTO v_unique_code
  FROM generate_series(1, 999) AS gs(code)
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.bookings b
    WHERE b.channel = 'public'
      AND b.status IN ('pending', 'waiting_verification', 'rejected')
      AND b.total_amount = (v_base_amount + gs.code)
  )
  ORDER BY random()
  LIMIT 1;

  IF v_unique_code IS NULL THEN
    RAISE EXCEPTION 'UNIQUE_CODE_EXHAUSTED: Semua kode unik transfer sedang penuh, coba beberapa saat lagi.' USING ERRCODE = 'P0001';
  END IF;

  v_total_amount := v_base_amount + v_unique_code;

  -- Normalisasi daftar nama pemegang tiket sesuai jumlah quantity
  FOR v_i IN 0..(p_quantity - 1) LOOP
    v_name_item := NULL;
    IF jsonb_typeof(COALESCE(p_attendee_names, '[]'::jsonb)) = 'array' THEN
      v_name_item := NULLIF(trim(COALESCE(p_attendee_names ->> v_i, '')), '');
    END IF;

    IF v_name_item IS NULL THEN
      IF v_i = 0 THEN
        v_name_item := trim(p_customer_name);
      ELSE
        v_name_item := 'Tamu ' || (v_i + 1)::text || ' - ' || trim(p_customer_name);
      END IF;
    END IF;

    v_attendees := v_attendees || to_jsonb(v_name_item);
  END LOOP;

  -- Generate booking_code pendek unik (T28-XXXX)
  v_attempt := 0;
  LOOP
    v_attempt := v_attempt + 1;
    v_booking_code := 'T28-' || lpad(floor(random() * 10000)::integer::text, 4, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.bookings WHERE booking_code = v_booking_code);
    IF v_attempt > 50 THEN
      v_booking_code := 'T28-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
      EXIT;
    END IF;
  END LOOP;

  -- Kunci kuota pada ticket_tiers
  UPDATE public.ticket_tiers
  SET reserved_count = reserved_count + p_quantity
  WHERE id = p_tier_id;

  -- Simpan pesanan dengan batas bayar 60 menit (1 jam)
  INSERT INTO public.bookings (
    booking_code,
    session_id,
    tier_id,
    channel,
    quantity,
    customer_name,
    customer_phone,
    customer_email,
    institution,
    attendee_names,
    unique_code,
    total_amount,
    status,
    expires_at
  )
  VALUES (
    v_booking_code,
    p_session_id,
    p_tier_id,
    'public',
    p_quantity,
    trim(p_customer_name),
    trim(p_customer_phone),
    lower(trim(p_customer_email)),
    trim(COALESCE(p_institution, '')),
    v_attendees,
    v_unique_code,
    v_total_amount,
    'pending',
    now() + interval '60 minutes'
  )
  RETURNING * INTO v_booking;

  RETURN jsonb_build_object(
    'id', v_booking.id,
    'booking_code', v_booking.booking_code,
    'access_token', v_booking.access_token,
    'unique_code', v_booking.unique_code,
    'total_amount', v_booking.total_amount,
    'status', v_booking.status,
    'expires_at', v_booking.expires_at,
    'attendee_names', v_booking.attendee_names
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- RPC 3: approve_booking(p_booking_id)
-- Memindahkan kuota dari reserved_count -> sold_count, menandai PAID,
-- dan membangkitkan baris tickets (1 QR unik per tiket) secara atomik.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_booking(
  p_booking_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking record;
  v_i integer;
  v_holder_name text;
  v_ticket_code text;
  v_ticket record;
  v_tickets jsonb := '[]'::jsonb;
  v_attempt integer;
BEGIN
  -- Pastikan hanya admin (atau service_role yang auth.uid() = NULL)
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN: Hanya admin yang dapat mengonfirmasi pembayaran.' USING ERRCODE = '42501';
  END IF;

  -- Kunci baris booking
  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND: Pesanan tidak ditemukan.' USING ERRCODE = 'P0001';
  END IF;

  IF v_booking.status = 'paid' THEN
    RAISE EXCEPTION 'ALREADY_PAID: Pesanan ini sudah berstatus PAID.' USING ERRCODE = 'P0001';
  END IF;

  IF v_booking.status IN ('expired', 'cancelled') THEN
    RAISE EXCEPTION 'INVALID_STATUS: Pesanan berstatus % tidak dapat dikonfirmasi.', v_booking.status USING ERRCODE = 'P0001';
  END IF;

  -- Kunci baris ticket_tiers dan pindahkan reserved -> sold
  PERFORM 1 FROM public.ticket_tiers WHERE id = v_booking.tier_id FOR UPDATE;

  UPDATE public.ticket_tiers
  SET
    reserved_count = GREATEST(0, reserved_count - v_booking.quantity),
    sold_count = sold_count + v_booking.quantity
  WHERE id = v_booking.tier_id;

  -- Update status booking menjadi paid
  UPDATE public.bookings
  SET
    status = 'paid',
    verified_at = now(),
    rejection_reason = NULL
  WHERE id = v_booking.id
  RETURNING * INTO v_booking;

  -- Bangkitkan 1 baris tickets per lembar tiket
  FOR v_i IN 0..(v_booking.quantity - 1) LOOP
    v_holder_name := NULLIF(trim(COALESCE(v_booking.attendee_names ->> v_i, '')), '');
    IF v_holder_name IS NULL THEN
      IF v_i = 0 THEN
        v_holder_name := v_booking.customer_name;
      ELSE
        v_holder_name := 'Tamu ' || (v_i + 1)::text || ' - ' || v_booking.customer_name;
      END IF;
    END IF;

    v_attempt := 0;
    LOOP
      v_attempt := v_attempt + 1;
      v_ticket_code := 'T28T-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.tickets WHERE ticket_code = v_ticket_code);
      IF v_attempt > 20 THEN
        RAISE EXCEPTION 'TICKET_CODE_GENERATION_FAILED';
      END IF;
    END LOOP;

    INSERT INTO public.tickets (
      ticket_code,
      session_id,
      tier_id,
      source_type,
      booking_id,
      holder_name,
      holder_institution
    )
    VALUES (
      v_ticket_code,
      v_booking.session_id,
      v_booking.tier_id,
      v_booking.channel,
      v_booking.id,
      v_holder_name,
      v_booking.institution
    )
    RETURNING id, ticket_code, holder_name, holder_institution INTO v_ticket;

    v_tickets := v_tickets || jsonb_build_object(
      'id', v_ticket.id,
      'ticket_code', v_ticket.ticket_code,
      'holder_name', v_ticket.holder_name,
      'holder_institution', v_ticket.holder_institution
    );
  END LOOP;

  RETURN jsonb_build_object(
    'booking_id', v_booking.id,
    'booking_code', v_booking.booking_code,
    'status', v_booking.status,
    'verified_at', v_booking.verified_at,
    'tickets', v_tickets
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- RPC 4: reject_or_cancel_booking(p_booking_id, p_action, p_reason)
-- p_action = 'reject' -> status REJECTED + alasan + perpanjang expires_at +30 menit
-- p_action = 'cancel' -> status CANCELLED + lepas reserved_count
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reject_or_cancel_booking(
  p_booking_id uuid,
  p_action text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking record;
  v_clean_action text := lower(trim(COALESCE(p_action, '')));
  v_reason text := NULLIF(trim(COALESCE(p_reason, '')), '');
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN: Hanya admin yang dapat menolak atau membatalkan pesanan.' USING ERRCODE = '42501';
  END IF;

  IF v_clean_action NOT IN ('reject', 'cancel') THEN
    RAISE EXCEPTION 'INVALID_ACTION: Aksi harus "reject" atau "cancel".' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND: Pesanan tidak ditemukan.' USING ERRCODE = 'P0001';
  END IF;

  IF v_booking.status NOT IN ('pending', 'waiting_verification', 'rejected') THEN
    RAISE EXCEPTION 'INVALID_STATUS: Pesanan berstatus % tidak dapat diubah.', v_booking.status USING ERRCODE = 'P0001';
  END IF;

  IF v_clean_action = 'reject' THEN
    UPDATE public.bookings
    SET
      status = 'rejected',
      rejection_reason = COALESCE(v_reason, 'Bukti pembayaran tidak valid. Silakan unggah ulang bukti transfer.'),
      expires_at = GREATEST(COALESCE(expires_at, now()), now()) + interval '30 minutes'
    WHERE id = v_booking.id
    RETURNING * INTO v_booking;
  ELSE
    -- Batalkan permanen & lepaskan kuota tertahan
    PERFORM 1 FROM public.ticket_tiers WHERE id = v_booking.tier_id FOR UPDATE;

    UPDATE public.ticket_tiers
    SET reserved_count = GREATEST(0, reserved_count - v_booking.quantity)
    WHERE id = v_booking.tier_id;

    UPDATE public.bookings
    SET
      status = 'cancelled',
      rejection_reason = COALESCE(v_reason, 'Pesanan dibatalkan oleh panitia.')
    WHERE id = v_booking.id
    RETURNING * INTO v_booking;
  END IF;

  RETURN jsonb_build_object(
    'booking_id', v_booking.id,
    'booking_code', v_booking.booking_code,
    'status', v_booking.status,
    'rejection_reason', v_booking.rejection_reason,
    'expires_at', v_booking.expires_at
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- RPC 5: atomic_checkin_ticket(p_ticket_code, p_session_id, p_scanned_by)
-- Validasi sesi aktif dan penandaan is_checked_in = true sekali pakai.
-- Mengembalikan indikator warna: green (Valid), yellow (Sudah Terpakai),
-- red (Tidak Valid / Salah Sesi).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.atomic_checkin_ticket(
  p_ticket_code text,
  p_session_id uuid,
  p_scanned_by uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text := upper(trim(COALESCE(p_ticket_code, '')));
  v_ticket record;
  v_tier_name text;
  v_scanner_id uuid := COALESCE(p_scanned_by, auth.uid());
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_gate_staff() THEN
    RAISE EXCEPTION 'FORBIDDEN: Hanya petugas pintu atau admin yang dapat melakukan check-in.' USING ERRCODE = '42501';
  END IF;

  IF v_code = '' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'INVALID_INPUT',
      'indicator', 'red',
      'message', 'Kode tiket kosong.'
    );
  END IF;

  -- Kunci baris tiket untuk mencegah double-scan paralel
  SELECT t.*, tt.name AS tier_name
  INTO v_ticket
  FROM public.tickets t
  LEFT JOIN public.ticket_tiers tt ON tt.id = t.tier_id
  WHERE upper(t.ticket_code) = v_code
  FOR UPDATE OF t;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'NOT_FOUND',
      'indicator', 'red',
      'message', 'Kode tiket tidak ditemukan.'
    );
  END IF;

  v_tier_name := COALESCE(v_ticket.tier_name, CASE WHEN v_ticket.source_type = 'invitation' THEN 'Tamu Undangan' ELSE '-' END);

  IF v_ticket.session_id <> p_session_id THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'WRONG_SESSION',
      'indicator', 'red',
      'message', 'Tiket bukan untuk sesi pertunjukan yang sedang aktif.',
      'ticket', jsonb_build_object(
        'ticket_code', v_ticket.ticket_code,
        'holder_name', v_ticket.holder_name,
        'holder_institution', v_ticket.holder_institution,
        'source_type', v_ticket.source_type,
        'tier_name', v_tier_name
      )
    );
  END IF;

  IF v_ticket.is_checked_in THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'ALREADY_CHECKED_IN',
      'indicator', 'yellow',
      'message', 'Tiket sudah pernah dipindai sebelumnya.',
      'checked_in_at', v_ticket.checked_in_at,
      'ticket', jsonb_build_object(
        'ticket_code', v_ticket.ticket_code,
        'holder_name', v_ticket.holder_name,
        'holder_institution', v_ticket.holder_institution,
        'source_type', v_ticket.source_type,
        'tier_name', v_tier_name
      )
    );
  END IF;

  UPDATE public.tickets
  SET
    is_checked_in = true,
    checked_in_at = now(),
    scanned_by = v_scanner_id
  WHERE id = v_ticket.id
  RETURNING checked_in_at INTO v_ticket.checked_in_at;

  RETURN jsonb_build_object(
    'ok', true,
    'code', 'VALID',
    'indicator', 'green',
    'message', 'Tiket valid. Silakan masuk.',
    'checked_in_at', v_ticket.checked_in_at,
    'ticket', jsonb_build_object(
      'id', v_ticket.id,
      'ticket_code', v_ticket.ticket_code,
      'holder_name', v_ticket.holder_name,
      'holder_institution', v_ticket.holder_institution,
      'source_type', v_ticket.source_type,
      'tier_name', v_tier_name
    )
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- RPC 6: atomic_checkin_partner(p_partner_code, p_session_id, p_quantity_entered, p_scanned_by)
-- Validasi kuota kolektif sekolah (mode rombongan atau satuan +1), memperbarui
-- checked_in_count secara atomik, mencatat partner_checkin_logs, dan memberi
-- indikator kuning jika payment_status != 'paid'.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.atomic_checkin_partner(
  p_partner_code text,
  p_session_id uuid,
  p_quantity_entered integer DEFAULT 1,
  p_scanned_by uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text := upper(trim(COALESCE(p_partner_code, '')));
  v_partner record;
  v_new_checked_in integer;
  v_remaining integer;
  v_scanner_id uuid := COALESCE(p_scanned_by, auth.uid());
  v_log_id uuid;
  v_indicator text;
  v_message text;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_gate_staff() THEN
    RAISE EXCEPTION 'FORBIDDEN: Hanya petugas pintu atau admin yang dapat melakukan check-in.' USING ERRCODE = '42501';
  END IF;

  IF v_code = '' OR p_quantity_entered IS NULL OR p_quantity_entered < 1 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'INVALID_INPUT',
      'indicator', 'red',
      'message', 'Kode Master QR atau jumlah masuk tidak valid.'
    );
  END IF;

  -- Kunci baris alokasi kolektif sekolah
  SELECT p.*, tt.name AS tier_name
  INTO v_partner
  FROM public.partner_allocations p
  JOIN public.ticket_tiers tt ON tt.id = p.tier_id
  WHERE upper(p.partner_code) = v_code
  FOR UPDATE OF p;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'NOT_FOUND',
      'indicator', 'red',
      'message', 'Kode Master QR kolektif tidak ditemukan.'
    );
  END IF;

  IF v_partner.session_id <> p_session_id THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'WRONG_SESSION',
      'indicator', 'red',
      'message', 'Master QR ini bukan untuk sesi pertunjukan yang sedang aktif.',
      'partner', jsonb_build_object(
        'partner_code', v_partner.partner_code,
        'school_or_partner_name', v_partner.school_or_partner_name,
        'pic_name', v_partner.pic_name
      )
    );
  END IF;

  IF v_partner.checked_in_count >= v_partner.ticket_quantity THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'QUOTA_FULL',
      'indicator', 'red',
      'message', 'KUOTA PENUH — seluruh kuota kolektif sudah check-in.',
      'partner', jsonb_build_object(
        'partner_code', v_partner.partner_code,
        'school_or_partner_name', v_partner.school_or_partner_name,
        'pic_name', v_partner.pic_name,
        'ticket_quantity', v_partner.ticket_quantity,
        'checked_in_count', v_partner.checked_in_count,
        'remaining', 0,
        'payment_status', v_partner.payment_status
      )
    );
  END IF;

  v_remaining := v_partner.ticket_quantity - v_partner.checked_in_count;
  IF p_quantity_entered > v_remaining THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'EXCEEDS_REMAINING',
      'indicator', 'red',
      'message', format('Jumlah masuk (%s) melebihi sisa kuota (%s).', p_quantity_entered, v_remaining),
      'partner', jsonb_build_object(
        'partner_code', v_partner.partner_code,
        'school_or_partner_name', v_partner.school_or_partner_name,
        'pic_name', v_partner.pic_name,
        'ticket_quantity', v_partner.ticket_quantity,
        'checked_in_count', v_partner.checked_in_count,
        'remaining', v_remaining,
        'payment_status', v_partner.payment_status
      )
    );
  END IF;

  v_new_checked_in := v_partner.checked_in_count + p_quantity_entered;

  UPDATE public.partner_allocations
  SET checked_in_count = v_new_checked_in
  WHERE id = v_partner.id;

  INSERT INTO public.partner_checkin_logs (
    partner_allocation_id,
    quantity_entered,
    scanned_by
  )
  VALUES (
    v_partner.id,
    p_quantity_entered,
    v_scanner_id
  )
  RETURNING id INTO v_log_id;

  IF v_partner.payment_status <> 'paid' THEN
    v_indicator := 'yellow';
    v_message := format(
      'Check-in tercatat (+%s), PERHATIAN: status pembayaran sekolah masih %s. Koordinasikan dengan bendahara.',
      p_quantity_entered,
      upper(v_partner.payment_status)
    );
  ELSE
    v_indicator := 'green';
    v_message := format(
      'Check-in kolektif valid (+%s). Total masuk %s / %s.',
      p_quantity_entered,
      v_new_checked_in,
      v_partner.ticket_quantity
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'code', CASE WHEN v_partner.payment_status <> 'paid' THEN 'VALID_PAYMENT_PENDING' ELSE 'VALID' END,
    'indicator', v_indicator,
    'payment_warning', (v_partner.payment_status <> 'paid'),
    'message', v_message,
    'log_id', v_log_id,
    'quantity_entered', p_quantity_entered,
    'partner', jsonb_build_object(
      'id', v_partner.id,
      'partner_code', v_partner.partner_code,
      'school_or_partner_name', v_partner.school_or_partner_name,
      'pic_name', v_partner.pic_name,
      'tier_name', v_partner.tier_name,
      'ticket_quantity', v_partner.ticket_quantity,
      'checked_in_count', v_new_checked_in,
      'remaining', v_partner.ticket_quantity - v_new_checked_in,
      'payment_status', v_partner.payment_status
    )
  );
END;
$$;

-- ============================================================================
-- 6. IZIN EKSEKUSI RPC (LEAST PRIVILEGE)
-- ============================================================================

REVOKE ALL ON FUNCTION public.expire_pending_bookings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.expire_pending_bookings() TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.create_public_booking(uuid, uuid, integer, text, text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_booking(uuid, uuid, integer, text, text, text, text, jsonb) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.approve_booking(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_booking(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.reject_or_cancel_booking(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reject_or_cancel_booking(uuid, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.atomic_checkin_ticket(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.atomic_checkin_ticket(text, uuid, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.atomic_checkin_partner(text, uuid, integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.atomic_checkin_partner(text, uuid, integer, uuid) TO authenticated, service_role;
