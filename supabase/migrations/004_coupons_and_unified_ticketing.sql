-- ============================================================================
-- Migrasi 004: Sistem Kupon Harga (Umum vs Pelajar/Mahasiswa) & RPC Atomik
-- ============================================================================

-- 1. Tabel Kupon Tiket (dikelola Admin)
CREATE TABLE IF NOT EXISTS public.ticket_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  label text NOT NULL,
  event_id uuid NULL REFERENCES public.events(id) ON DELETE CASCADE,
  discount_type text NOT NULL CHECK (discount_type IN ('fixed_price', 'amount_off', 'percent_off')),
  discount_value integer NOT NULL CHECK (discount_value >= 0),
  max_uses integer NULL CHECK (max_uses IS NULL OR max_uses > 0),
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ticket_coupons_code_upper_uidx
  ON public.ticket_coupons (upper(trim(code)));

CREATE INDEX IF NOT EXISTS ticket_coupons_event_id_idx
  ON public.ticket_coupons (event_id);

-- RLS ketat: hanya admin yang dapat membaca/mengelola daftar kupon.
-- Validasi publik dilakukan lewat API server (service_role) berdasarkan kode spesifik.
ALTER TABLE public.ticket_coupons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ticket_coupons_admin_all" ON public.ticket_coupons;
CREATE POLICY "ticket_coupons_admin_all"
  ON public.ticket_coupons FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 2. Kolom pelacakan kupon pada bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS coupon_id uuid NULL REFERENCES public.ticket_coupons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS coupon_code text NULL,
  ADD COLUMN IF NOT EXISTS coupon_label text NULL,
  ADD COLUMN IF NOT EXISTS unit_price integer NULL,
  ADD COLUMN IF NOT EXISTS discount_amount integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS bookings_coupon_id_idx
  ON public.bookings (coupon_id)
  WHERE coupon_id IS NOT NULL;

-- 3. Perbarui expire_pending_bookings() agar juga melepas used_count kupon secara atomik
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
  CREATE TEMP TABLE IF NOT EXISTS _tmp_expired_bookings (
    tier_id uuid,
    coupon_id uuid,
    quantity integer
  ) ON COMMIT DROP;

  TRUNCATE _tmp_expired_bookings;

  WITH target_bookings AS (
    SELECT id, tier_id, coupon_id, quantity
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
    RETURNING t.tier_id, t.coupon_id, t.quantity
  )
  INSERT INTO _tmp_expired_bookings (tier_id, coupon_id, quantity)
  SELECT tier_id, coupon_id, quantity
  FROM updated_bookings;

  SELECT COUNT(*)::integer
  INTO v_expired_count
  FROM _tmp_expired_bookings;

  -- Lepaskan kuota tertahan pada ticket_tiers secara terurut
  FOR v_rec IN
    SELECT tier_id, SUM(quantity)::integer AS released_qty
    FROM _tmp_expired_bookings
    GROUP BY tier_id
    ORDER BY tier_id
  LOOP
    PERFORM 1 FROM public.ticket_tiers WHERE id = v_rec.tier_id FOR UPDATE;
    UPDATE public.ticket_tiers
    SET reserved_count = GREATEST(0, reserved_count - v_rec.released_qty)
    WHERE id = v_rec.tier_id;
  END LOOP;

  -- Lepaskan pemakaian kupon yang kedaluwarsa secara terurut
  FOR v_rec IN
    SELECT coupon_id, SUM(quantity)::integer AS released_qty
    FROM _tmp_expired_bookings
    WHERE coupon_id IS NOT NULL
    GROUP BY coupon_id
    ORDER BY coupon_id
  LOOP
    PERFORM 1 FROM public.ticket_coupons WHERE id = v_rec.coupon_id FOR UPDATE;
    UPDATE public.ticket_coupons
    SET used_count = GREATEST(0, used_count - v_rec.released_qty)
    WHERE id = v_rec.coupon_id;
  END LOOP;

  RETURN v_expired_count;
END;
$$;

-- 4. Perbarui reject_or_cancel_booking() agar pembatalan juga melepas used_count kupon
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
    PERFORM 1 FROM public.ticket_tiers WHERE id = v_booking.tier_id FOR UPDATE;

    UPDATE public.ticket_tiers
    SET reserved_count = GREATEST(0, reserved_count - v_booking.quantity)
    WHERE id = v_booking.tier_id;

    IF v_booking.coupon_id IS NOT NULL THEN
      PERFORM 1 FROM public.ticket_coupons WHERE id = v_booking.coupon_id FOR UPDATE;
      UPDATE public.ticket_coupons
      SET used_count = GREATEST(0, used_count - v_booking.quantity)
      WHERE id = v_booking.coupon_id;
    END IF;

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

-- 5. Ganti create_public_booking dengan dukungan p_coupon_code atomik
DROP FUNCTION IF EXISTS public.create_public_booking(uuid, uuid, integer, text, text, text, text, jsonb);

CREATE OR REPLACE FUNCTION public.create_public_booking(
  p_session_id uuid,
  p_tier_id uuid,
  p_quantity integer,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_institution text DEFAULT '',
  p_attendee_names jsonb DEFAULT '[]'::jsonb,
  p_coupon_code text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tier record;
  v_coupon record;
  v_clean_coupon text := upper(trim(COALESCE(p_coupon_code, '')));
  v_coupon_id uuid := NULL;
  v_coupon_code text := NULL;
  v_coupon_label text := NULL;
  v_unit_price integer;
  v_discount_amount integer := 0;
  v_remaining integer;
  v_base_amount integer;
  v_unique_code integer := 0;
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

  -- Lepaskan pesanan pending yang kedaluwarsa terlebih dahulu
  PERFORM public.expire_pending_bookings();

  -- Kunci baris tiket & validasi event/sesi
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
    s.event_id,
    s.is_active AS session_active,
    e.status AS event_status
  INTO v_tier
  FROM public.ticket_tiers t
  JOIN public.event_sessions s ON s.id = t.session_id
  JOIN public.events e ON e.id = s.event_id
  WHERE t.id = p_tier_id
  FOR UPDATE OF t;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TIER_NOT_FOUND: Tiket untuk sesi ini tidak ditemukan.' USING ERRCODE = 'P0001';
  END IF;

  IF v_tier.session_id <> p_session_id THEN
    RAISE EXCEPTION 'SESSION_MISMATCH: Tiket tidak sesuai dengan sesi yang dipilih.' USING ERRCODE = 'P0001';
  END IF;

  IF v_tier.event_status <> 'published' OR NOT v_tier.session_active THEN
    RAISE EXCEPTION 'EVENT_CLOSED: Pementasan atau sesi tidak sedang membuka penjualan.' USING ERRCODE = 'P0001';
  END IF;

  IF NOT v_tier.is_open THEN
    RAISE EXCEPTION 'TIER_CLOSED: Penjualan tiket untuk sesi ini sedang ditutup.' USING ERRCODE = 'P0001';
  END IF;

  v_remaining := v_tier.quota - (v_tier.reserved_count + v_tier.sold_count + v_tier.partner_count);
  IF v_remaining < p_quantity THEN
    RAISE EXCEPTION 'INSUFFICIENT_QUOTA: Sisa kuota tidak mencukupi (tersisa %).', v_remaining USING ERRCODE = 'P0001';
  END IF;

  v_unit_price := v_tier.price;

  -- Validasi & kunci kupon secara atomik jika diisi
  IF v_clean_coupon <> '' THEN
    SELECT *
    INTO v_coupon
    FROM public.ticket_coupons
    WHERE upper(trim(code)) = v_clean_coupon
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'COUPON_NOT_FOUND: Kode kupon tidak ditemukan.' USING ERRCODE = 'P0001';
    END IF;

    IF NOT v_coupon.is_active THEN
      RAISE EXCEPTION 'COUPON_INACTIVE: Kode kupon sudah tidak aktif.' USING ERRCODE = 'P0001';
    END IF;

    IF v_coupon.expires_at IS NOT NULL AND v_coupon.expires_at < now() THEN
      RAISE EXCEPTION 'COUPON_EXPIRED: Masa berlaku kupon telah berakhir.' USING ERRCODE = 'P0001';
    END IF;

    IF v_coupon.event_id IS NOT NULL AND v_coupon.event_id <> v_tier.event_id THEN
      RAISE EXCEPTION 'COUPON_EVENT_MISMATCH: Kupon tidak berlaku untuk pementasan ini.' USING ERRCODE = 'P0001';
    END IF;

    IF v_coupon.max_uses IS NOT NULL AND (v_coupon.used_count + p_quantity) > v_coupon.max_uses THEN
      RAISE EXCEPTION 'COUPON_EXHAUSTED: Sisa kuota penggunaan kupon tidak mencukupi.' USING ERRCODE = 'P0001';
    END IF;

    IF v_coupon.discount_type = 'fixed_price' THEN
      v_unit_price := LEAST(v_tier.price, GREATEST(0, v_coupon.discount_value));
    ELSIF v_coupon.discount_type = 'amount_off' THEN
      v_unit_price := GREATEST(0, v_tier.price - v_coupon.discount_value);
    ELSIF v_coupon.discount_type = 'percent_off' THEN
      v_unit_price := GREATEST(
        0,
        ROUND(v_tier.price * (100 - LEAST(100, v_coupon.discount_value)) / 100.0)::integer
      );
    END IF;

    v_discount_amount := GREATEST(0, (v_tier.price - v_unit_price) * p_quantity);
    v_coupon_id := v_coupon.id;
    v_coupon_code := upper(trim(v_coupon.code));
    v_coupon_label := v_coupon.label;

    UPDATE public.ticket_coupons
    SET used_count = used_count + p_quantity
    WHERE id = v_coupon.id;
  END IF;

  v_base_amount := v_unit_price * p_quantity;

  IF v_base_amount > 0 THEN
    PERFORM pg_advisory_xact_lock(hashtext('teater28_unique_code_' || v_base_amount::text));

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
  ELSE
    v_unique_code := 0;
    v_total_amount := 0;
  END IF;

  -- Normalisasi nama pemegang tiket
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

  -- Generate booking_code unik (T28-XXXX)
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

  -- Kunci kuota tiket
  UPDATE public.ticket_tiers
  SET reserved_count = reserved_count + p_quantity
  WHERE id = p_tier_id;

  -- Simpan booking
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
    coupon_id,
    coupon_code,
    coupon_label,
    unit_price,
    discount_amount,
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
    v_coupon_id,
    v_coupon_code,
    v_coupon_label,
    v_unit_price,
    v_discount_amount,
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
    'unit_price', v_booking.unit_price,
    'discount_amount', v_booking.discount_amount,
    'coupon_code', v_booking.coupon_code,
    'coupon_label', v_booking.coupon_label,
    'status', v_booking.status,
    'expires_at', v_booking.expires_at,
    'attendee_names', v_booking.attendee_names
  );
END;
$$;

-- 6. Pertahankan izin RPC ketat (selaras Migrasi 003)
REVOKE ALL ON FUNCTION public.create_public_booking(uuid, uuid, integer, text, text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_public_booking(uuid, uuid, integer, text, text, text, text, jsonb, text) TO service_role;

REVOKE ALL ON FUNCTION public.reject_or_cancel_booking(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_or_cancel_booking(uuid, text, text) TO authenticated, service_role;
