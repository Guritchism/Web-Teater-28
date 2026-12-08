-- 008_security_performance_hardening.sql
-- Memperketat izin eksekusi RPC SECURITY DEFINER (hanya service_role dari backend Next.js),
-- memperbaiki initplan RLS admin_users_self_read, dan menambah index foreign key yang belum ada.

-- 1. Revoke eksekusi publik / authenticated pada RPC mutasi & utilitas backend
REVOKE EXECUTE ON FUNCTION public.expire_pending_bookings() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_pending_bookings() TO service_role;

REVOKE EXECUTE ON FUNCTION public.approve_booking(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_booking(uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.reject_or_cancel_booking(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reject_or_cancel_booking(uuid, text, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.atomic_checkin_ticket(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atomic_checkin_ticket(text, uuid, uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.atomic_checkin_partner(text, uuid, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atomic_checkin_partner(text, uuid, integer, uuid) TO service_role;

-- 2. Optimasi initplan RLS pada public.admin_users
DROP POLICY IF EXISTS admin_users_self_read ON public.admin_users;
CREATE POLICY admin_users_self_read
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = id);

-- 3. Covering index untuk foreign key yang belum terindeks
CREATE INDEX IF NOT EXISTS idx_events_production_id ON public.events (production_id);
CREATE INDEX IF NOT EXISTS idx_partner_checkin_logs_scanned_by ON public.partner_checkin_logs (scanned_by);
CREATE INDEX IF NOT EXISTS idx_tickets_scanned_by ON public.tickets (scanned_by);
CREATE INDEX IF NOT EXISTS idx_tickets_tier_id ON public.tickets (tier_id);
