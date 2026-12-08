-- ============================================================================
-- Migrasi 003: Perketat Izin Eksekusi RPC (Cabut Default Privilege anon)
-- Memastikan RPC admin, check-in gate, dan checkout hanya bisa dipanggil
-- lewat server Next.js (service_role) atau staf terautentikasi.
-- ============================================================================

REVOKE ALL ON FUNCTION public.create_public_booking(uuid, uuid, integer, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_public_booking(uuid, uuid, integer, text, text, text, text, jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.approve_booking(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_booking(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.reject_or_cancel_booking(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_or_cancel_booking(uuid, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.atomic_checkin_ticket(text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atomic_checkin_ticket(text, uuid, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.atomic_checkin_partner(text, uuid, integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atomic_checkin_partner(text, uuid, integer, uuid) TO authenticated, service_role;
