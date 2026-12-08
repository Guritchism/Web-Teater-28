import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { formatDateTimeWib } from "@/lib/utils/format";
import type {
  BookingChannel,
  BookingStatus,
  EventStatus,
  PartnerPaymentStatus,
  TicketSourceType,
} from "@/types/database";

export interface ExportEventOption {
  id: string;
  title: string;
  status: EventStatus;
}

export interface ExportSessionOption {
  id: string;
  event_id: string;
  event_title: string;
  session_name: string;
  session_datetime: string;
}

export interface Sheet1TransactionRow {
  no: number;
  booking_code: string;
  channel_label: string;
  session_label: string;
  created_at_label: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  institution: string;
  tier_name: string;
  quantity: number;
  unique_code: number;
  total_amount: number;
  status_label: string;
  verified_at_label: string;
}

export interface Sheet2PartnerRow {
  no: number;
  partner_code: string;
  session_label: string;
  school_or_partner_name: string;
  pic_name: string;
  pic_phone: string;
  tier_name: string;
  ticket_quantity: number;
  checked_in_count: number;
  remaining_count: number;
  agreed_amount: number;
  payment_status_label: string;
}

export interface Sheet3AudienceRow {
  no: number;
  ticket_code: string;
  session_label: string;
  source_label: string;
  holder_name: string;
  holder_institution: string;
  tier_name: string;
  attendance_label: string;
  checked_in_at_label: string;
}

export interface Sheet4SummaryRow {
  event_title: string;
  session_label: string;
  tier_name: string;
  total_quota: number;
  reserved_pending: number;
  sold_public: number;
  sold_ots: number;
  partner_allocated: number;
  invitations: number;
  remaining_quota: number;
  revenue_public_ots: number;
  revenue_partner_paid: number;
  grand_total_revenue: number;
}

export interface Sheet4Totals {
  total_quota: number;
  reserved_pending: number;
  sold_public: number;
  sold_ots: number;
  partner_allocated: number;
  invitations: number;
  remaining_quota: number;
  revenue_public_ots: number;
  revenue_partner_paid: number;
  grand_total_revenue: number;
}

export interface ExportReportDataset {
  filters: {
    eventId: string;
    sessionId: string;
  };
  events: ExportEventOption[];
  sessions: ExportSessionOption[];
  sheet1: Sheet1TransactionRow[];
  sheet2: Sheet2PartnerRow[];
  sheet3: Sheet3AudienceRow[];
  sheet4: Sheet4SummaryRow[];
  sheet4Totals: Sheet4Totals;
}

function channelLabel(channel: BookingChannel): string {
  return channel === "public" ? "PUBLIK" : "OTS";
}

function bookingStatusLabel(status: BookingStatus): string {
  switch (status) {
    case "pending":
      return "Menunggu Bayar";
    case "waiting_verification":
      return "Menunggu Verifikasi";
    case "rejected":
      return "Ditolak";
    case "paid":
      return "Lunas";
    case "expired":
      return "Kedaluwarsa";
    case "cancelled":
      return "Dibatalkan";
  }
}

function partnerPaymentLabel(status: PartnerPaymentStatus): string {
  switch (status) {
    case "paid":
      return "LUNAS";
    case "dp":
      return "DP";
    case "unpaid":
      return "BELUM BAYAR";
  }
}

function ticketSourceLabel(source: TicketSourceType): string {
  switch (source) {
    case "public":
      return "PUBLIK";
    case "ots":
      return "OTS";
    case "invitation":
      return "UNDANGAN";
  }
}

export async function getExportReportData(filters?: {
  eventId?: string;
  sessionId?: string;
}): Promise<ExportReportDataset> {
  const admin = createAdminClient();

  try {
    await admin.rpc("expire_pending_bookings");
  } catch {
    // Best-effort lazy expiration
  }

  const requestedEventId = filters?.eventId?.trim() || "";
  const requestedSessionId = filters?.sessionId?.trim() || "";

  const [eventsRes, allSessionsRes] = await Promise.all([
    admin
      .from("events")
      .select("id, title, status, created_at")
      .order("created_at", { ascending: false }),
    admin
      .from("event_sessions")
      .select("id, event_id, session_name, session_datetime")
      .order("session_datetime", { ascending: true }),
  ]);

  const events = eventsRes.data ?? [];
  const allSessions = allSessionsRes.data ?? [];

  const eventMap = new Map(events.map((ev) => [ev.id, ev]));

  const sessionOptions: ExportSessionOption[] = allSessions.map((s) => ({
    id: s.id,
    event_id: s.event_id,
    event_title: eventMap.get(s.event_id)?.title ?? "Pementasan",
    session_name: s.session_name,
    session_datetime: s.session_datetime,
  }));

  const targetSessionIds = allSessions
    .filter((s) => {
      if (requestedSessionId) {
        return s.id === requestedSessionId;
      }
      if (requestedEventId) {
        return s.event_id === requestedEventId;
      }
      return true;
    })
    .map((s) => s.id);

  const sessionMap = new Map(
    sessionOptions.map((s) => [s.id, s])
  );

  const emptyTotals: Sheet4Totals = {
    total_quota: 0,
    reserved_pending: 0,
    sold_public: 0,
    sold_ots: 0,
    partner_allocated: 0,
    invitations: 0,
    remaining_quota: 0,
    revenue_public_ots: 0,
    revenue_partner_paid: 0,
    grand_total_revenue: 0,
  };

  if (targetSessionIds.length === 0) {
    return {
      filters: {
        eventId: requestedEventId,
        sessionId: requestedSessionId,
      },
      events: events.map((ev) => ({
        id: ev.id,
        title: ev.title,
        status: ev.status,
      })),
      sessions: sessionOptions,
      sheet1: [],
      sheet2: [],
      sheet3: [],
      sheet4: [],
      sheet4Totals: emptyTotals,
    };
  }

  const [tiersRes, bookingsRes, partnersRes, ticketsRes] = await Promise.all([
    admin
      .from("ticket_tiers")
      .select(
        "id, session_id, name, price, quota, reserved_count, sold_count, partner_count"
      )
      .in("session_id", targetSessionIds)
      .order("price", { ascending: true }),
    admin
      .from("bookings")
      .select(
        "id, booking_code, session_id, tier_id, channel, quantity, customer_name, customer_phone, customer_email, institution, unique_code, total_amount, status, created_at, verified_at"
      )
      .in("session_id", targetSessionIds)
      .order("created_at", { ascending: false }),
    admin
      .from("partner_allocations")
      .select(
        "id, partner_code, session_id, tier_id, school_or_partner_name, pic_name, pic_phone, ticket_quantity, checked_in_count, agreed_amount, payment_status, created_at"
      )
      .in("session_id", targetSessionIds)
      .order("created_at", { ascending: false }),
    admin
      .from("tickets")
      .select(
        "id, ticket_code, session_id, tier_id, source_type, holder_name, holder_institution, is_checked_in, checked_in_at, created_at"
      )
      .in("session_id", targetSessionIds)
      .order("created_at", { ascending: true }),
  ]);

  const tiers = tiersRes.data ?? [];
  const bookings = bookingsRes.data ?? [];
  const partners = partnersRes.data ?? [];
  const tickets = ticketsRes.data ?? [];

  const tierMap = new Map(tiers.map((t) => [t.id, t]));

  const formatSessionLabel = (sessionId: string): string => {
    const s = sessionMap.get(sessionId);
    if (!s) return "Sesi Tidak Diketahui";
    return `${s.event_title} · ${s.session_name}`;
  };

  // Sheet 1: Transaksi Publik & OTS
  const sheet1: Sheet1TransactionRow[] = bookings.map((b, index) => ({
    no: index + 1,
    booking_code: b.booking_code,
    channel_label: channelLabel(b.channel),
    session_label: formatSessionLabel(b.session_id),
    created_at_label: formatDateTimeWib(b.created_at),
    customer_name: b.customer_name,
    customer_phone: b.customer_phone,
    customer_email: b.customer_email,
    institution: b.institution || "-",
    tier_name: tierMap.get(b.tier_id)?.name ?? "-",
    quantity: b.quantity,
    unique_code: b.unique_code,
    total_amount: b.total_amount,
    status_label: bookingStatusLabel(b.status),
    verified_at_label: b.verified_at ? formatDateTimeWib(b.verified_at) : "-",
  }));

  // Sheet 2: Kolektif Sekolah
  const sheet2: Sheet2PartnerRow[] = partners.map((p, index) => ({
    no: index + 1,
    partner_code: p.partner_code,
    session_label: formatSessionLabel(p.session_id),
    school_or_partner_name: p.school_or_partner_name,
    pic_name: p.pic_name,
    pic_phone: p.pic_phone,
    tier_name: tierMap.get(p.tier_id)?.name ?? "-",
    ticket_quantity: p.ticket_quantity,
    checked_in_count: p.checked_in_count,
    remaining_count: Math.max(0, p.ticket_quantity - p.checked_in_count),
    agreed_amount: p.agreed_amount,
    payment_status_label: partnerPaymentLabel(p.payment_status),
  }));

  // Sheet 3: Daftar Penonton & Gate
  const sheet3: Sheet3AudienceRow[] = tickets.map((t, index) => ({
    no: index + 1,
    ticket_code: t.ticket_code,
    session_label: formatSessionLabel(t.session_id),
    source_label: ticketSourceLabel(t.source_type),
    holder_name: t.holder_name,
    holder_institution: t.holder_institution || "-",
    tier_name: t.tier_id ? (tierMap.get(t.tier_id)?.name ?? "-") : "Undangan",
    attendance_label: t.is_checked_in ? "SUDAH MASUK" : "BELUM MASUK",
    checked_in_at_label: t.checked_in_at
      ? formatDateTimeWib(t.checked_in_at)
      : "-",
  }));

  // Agregasi untuk Sheet 4: Ringkasan Kuota & Keuangan
  const ticketBreakdownByTier = new Map<
    string,
    { public: number; ots: number; invitation: number }
  >();
  for (const t of tickets) {
    if (!t.tier_id) continue;
    const cur = ticketBreakdownByTier.get(t.tier_id) ?? {
      public: 0,
      ots: 0,
      invitation: 0,
    };
    if (t.source_type === "public") cur.public += 1;
    else if (t.source_type === "ots") cur.ots += 1;
    else if (t.source_type === "invitation") cur.invitation += 1;
    ticketBreakdownByTier.set(t.tier_id, cur);
  }

  const paidBookingRevenueByTier = new Map<string, number>();
  for (const b of bookings) {
    if (b.status !== "paid") continue;
    paidBookingRevenueByTier.set(
      b.tier_id,
      (paidBookingRevenueByTier.get(b.tier_id) ?? 0) + b.total_amount
    );
  }

  const paidPartnerRevenueByTier = new Map<string, number>();
  for (const p of partners) {
    if (p.payment_status !== "paid") continue;
    paidPartnerRevenueByTier.set(
      p.tier_id,
      (paidPartnerRevenueByTier.get(p.tier_id) ?? 0) + p.agreed_amount
    );
  }

  const sheet4: Sheet4SummaryRow[] = tiers
    .map((tier) => {
      const s = sessionMap.get(tier.session_id);
      const counts = ticketBreakdownByTier.get(tier.id) ?? {
        public: 0,
        ots: 0,
        invitation: 0,
      };
      const revenuePublicOts = paidBookingRevenueByTier.get(tier.id) ?? 0;
      const revenuePartnerPaid = paidPartnerRevenueByTier.get(tier.id) ?? 0;
      const remainingQuota = Math.max(
        0,
        tier.quota - (tier.reserved_count + tier.sold_count + tier.partner_count)
      );

      return {
        sortKey: s ? new Date(s.session_datetime).getTime() : 0,
        row: {
          event_title: s?.event_title ?? "Pementasan",
          session_label: s?.session_name ?? "Sesi",
          tier_name: tier.name,
          total_quota: tier.quota,
          reserved_pending: tier.reserved_count,
          sold_public: counts.public,
          sold_ots: counts.ots,
          partner_allocated: tier.partner_count,
          invitations: counts.invitation,
          remaining_quota: remainingQuota,
          revenue_public_ots: revenuePublicOts,
          revenue_partner_paid: revenuePartnerPaid,
          grand_total_revenue: revenuePublicOts + revenuePartnerPaid,
        },
      };
    })
    .sort((a, b) => a.sortKey - b.sortKey)
    .map((item) => item.row);

  const sheet4Totals = sheet4.reduce<Sheet4Totals>(
    (acc, row) => ({
      total_quota: acc.total_quota + row.total_quota,
      reserved_pending: acc.reserved_pending + row.reserved_pending,
      sold_public: acc.sold_public + row.sold_public,
      sold_ots: acc.sold_ots + row.sold_ots,
      partner_allocated: acc.partner_allocated + row.partner_allocated,
      invitations: acc.invitations + row.invitations,
      remaining_quota: acc.remaining_quota + row.remaining_quota,
      revenue_public_ots: acc.revenue_public_ots + row.revenue_public_ots,
      revenue_partner_paid: acc.revenue_partner_paid + row.revenue_partner_paid,
      grand_total_revenue: acc.grand_total_revenue + row.grand_total_revenue,
    }),
    emptyTotals
  );

  return {
    filters: {
      eventId: requestedEventId,
      sessionId: requestedSessionId,
    },
    events: events.map((ev) => ({
      id: ev.id,
      title: ev.title,
      status: ev.status,
    })),
    sessions: sessionOptions,
    sheet1,
    sheet2,
    sheet3,
    sheet4,
    sheet4Totals,
  };
}
