import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { EventStatus, PartnerPaymentStatus, TicketSourceType } from "@/types/database";

export interface ScannerHistoryItem {
  id: string;
  kind: "single" | "partner";
  code: string;
  holder_or_school: string;
  detail: string;
  quantity_entered: number;
  indicator: "green" | "yellow" | "red";
  message: string;
  checked_in_at: string;
}

export interface ScannerSessionSummary {
  session_id: string;
  event_id: string;
  event_title: string;
  event_slug: string;
  event_status: EventStatus;
  venue: string;
  session_name: string;
  session_datetime: string;
  is_active: boolean;
  single_tickets_total: number;
  single_tickets_checked_in: number;
  partner_quota_total: number;
  partner_checked_in_total: number;
  total_expected: number;
  total_checked_in: number;
  recent_logs: ScannerHistoryItem[];
}

export interface InspectCodeResult {
  found: boolean;
  kind: "single" | "partner" | "unknown";
  session_match: boolean;
  indicator: "green" | "yellow" | "red";
  message: string;
  code: string;
  single_ticket?: {
    id: string;
    ticket_code: string;
    session_id: string;
    session_label: string;
    holder_name: string;
    holder_institution: string;
    source_type: TicketSourceType;
    tier_name: string;
    is_checked_in: boolean;
    checked_in_at: string | null;
  };
  partner_allocation?: {
    id: string;
    partner_code: string;
    session_id: string;
    session_label: string;
    school_or_partner_name: string;
    pic_name: string;
    pic_phone: string;
    tier_name: string;
    ticket_quantity: number;
    checked_in_count: number;
    remaining: number;
    payment_status: PartnerPaymentStatus;
    agreed_amount: number;
    notes: string | null;
  };
}

function sourceTypeLabel(sourceType: TicketSourceType): string {
  switch (sourceType) {
    case "public":
      return "Publik";
    case "ots":
      return "OTS";
    case "invitation":
      return "Undangan";
  }
}

function paymentStatusLabel(status: PartnerPaymentStatus): string {
  switch (status) {
    case "paid":
      return "Lunas";
    case "dp":
      return "DP";
    case "unpaid":
      return "Belum Bayar";
  }
}

export async function getScannerSessionsData(): Promise<ScannerSessionSummary[]> {
  const admin = createAdminClient();

  const { data: eventsData, error: eventsError } = await admin
    .from("events")
    .select("id, title, slug, venue, status, created_at")
    .in("status", ["published", "closed"])
    .order("created_at", { ascending: false });

  if (eventsError || !eventsData || eventsData.length === 0) {
    return [];
  }

  const eventMap = new Map(eventsData.map((ev) => [ev.id, ev]));
  const eventIds = eventsData.map((ev) => ev.id);

  const { data: sessionsData, error: sessionsError } = await admin
    .from("event_sessions")
    .select("id, event_id, session_name, session_datetime, is_active")
    .in("event_id", eventIds)
    .eq("is_active", true)
    .order("session_datetime", { ascending: true });

  if (sessionsError || !sessionsData || sessionsData.length === 0) {
    return [];
  }

  const sessionIds = sessionsData.map((s) => s.id);

  const [ticketsRes, partnersRes] = await Promise.all([
    admin
      .from("tickets")
      .select(
        "id, ticket_code, session_id, source_type, holder_name, holder_institution, is_checked_in, checked_in_at"
      )
      .in("session_id", sessionIds),
    admin
      .from("partner_allocations")
      .select(
        "id, partner_code, session_id, school_or_partner_name, pic_name, ticket_quantity, checked_in_count, payment_status"
      )
      .in("session_id", sessionIds),
  ]);

  const tickets = ticketsRes.data ?? [];
  const partners = partnersRes.data ?? [];

  const partnerById = new Map(partners.map((p) => [p.id, p]));
  const partnerIds = partners.map((p) => p.id);

  const partnerLogsRes =
    partnerIds.length > 0
      ? await admin
          .from("partner_checkin_logs")
          .select("id, partner_allocation_id, quantity_entered, checked_in_at")
          .in("partner_allocation_id", partnerIds)
          .order("checked_in_at", { ascending: false })
          .limit(60)
      : { data: [] as Array<{ id: string; partner_allocation_id: string; quantity_entered: number; checked_in_at: string }> };

  const singleStatsBySession = new Map<string, { total: number; checkedIn: number }>();
  const singleLogsBySession = new Map<string, ScannerHistoryItem[]>();

  for (const t of tickets) {
    const cur = singleStatsBySession.get(t.session_id) ?? { total: 0, checkedIn: 0 };
    cur.total += 1;
    if (t.is_checked_in) {
      cur.checkedIn += 1;
      if (t.checked_in_at) {
        const logs = singleLogsBySession.get(t.session_id) ?? [];
        logs.push({
          id: `ticket-${t.id}`,
          kind: "single",
          code: t.ticket_code,
          holder_or_school: t.holder_name,
          detail: `${sourceTypeLabel(t.source_type)}${t.holder_institution ? ` · ${t.holder_institution}` : ""}`,
          quantity_entered: 1,
          indicator: "green",
          message: "Tiket satuan masuk",
          checked_in_at: t.checked_in_at,
        });
        singleLogsBySession.set(t.session_id, logs);
      }
    }
    singleStatsBySession.set(t.session_id, cur);
  }

  const partnerStatsBySession = new Map<string, { total: number; checkedIn: number }>();
  for (const p of partners) {
    const cur = partnerStatsBySession.get(p.session_id) ?? { total: 0, checkedIn: 0 };
    cur.total += p.ticket_quantity;
    cur.checkedIn += p.checked_in_count;
    partnerStatsBySession.set(p.session_id, cur);
  }

  const partnerLogsBySession = new Map<string, ScannerHistoryItem[]>();
  for (const log of partnerLogsRes.data ?? []) {
    const partner = partnerById.get(log.partner_allocation_id);
    if (!partner) continue;
    const logs = partnerLogsBySession.get(partner.session_id) ?? [];
    logs.push({
      id: `partner-${log.id}`,
      kind: "partner",
      code: partner.partner_code,
      holder_or_school: partner.school_or_partner_name,
      detail: `Kolektif · PIC ${partner.pic_name} (${paymentStatusLabel(partner.payment_status)})`,
      quantity_entered: log.quantity_entered,
      indicator: partner.payment_status === "paid" ? "green" : "yellow",
      message: `${log.quantity_entered} orang masuk rombongan`,
      checked_in_at: log.checked_in_at,
    });
    partnerLogsBySession.set(partner.session_id, logs);
  }

  const summaries: ScannerSessionSummary[] = [];
  for (const session of sessionsData) {
    const ev = eventMap.get(session.event_id);
    if (!ev) continue;

    const singleStat = singleStatsBySession.get(session.id) ?? { total: 0, checkedIn: 0 };
    const partnerStat = partnerStatsBySession.get(session.id) ?? { total: 0, checkedIn: 0 };

    const mergedLogs = [
      ...(singleLogsBySession.get(session.id) ?? []),
      ...(partnerLogsBySession.get(session.id) ?? []),
    ]
      .sort(
        (a, b) =>
          new Date(b.checked_in_at).getTime() - new Date(a.checked_in_at).getTime()
      )
      .slice(0, 10);

    summaries.push({
      session_id: session.id,
      event_id: ev.id,
      event_title: ev.title,
      event_slug: ev.slug,
      event_status: ev.status,
      venue: ev.venue,
      session_name: session.session_name,
      session_datetime: session.session_datetime,
      is_active: session.is_active,
      single_tickets_total: singleStat.total,
      single_tickets_checked_in: singleStat.checkedIn,
      partner_quota_total: partnerStat.total,
      partner_checked_in_total: partnerStat.checkedIn,
      total_expected: singleStat.total + partnerStat.total,
      total_checked_in: singleStat.checkedIn + partnerStat.checkedIn,
      recent_logs: mergedLogs,
    });
  }

  // Prioritaskan event published terlebih dahulu, baru closed
  summaries.sort((a, b) => {
    if (a.event_status !== b.event_status) {
      return a.event_status === "published" ? -1 : 1;
    }
    return (
      new Date(a.session_datetime).getTime() -
      new Date(b.session_datetime).getTime()
    );
  });

  return summaries;
}

export async function inspectScannerCode(
  sessionId: string,
  rawCode: string
): Promise<InspectCodeResult> {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return {
      found: false,
      kind: "unknown",
      session_match: false,
      indicator: "red",
      message: "Kode tiket atau Master QR tidak boleh kosong.",
      code,
    };
  }

  const admin = createAdminClient();

  // 1. Cek Master QR Kolektif Sekolah/Mitra terlebih dahulu
  const { data: partnerData } = await admin
    .from("partner_allocations")
    .select(
      "id, partner_code, session_id, tier_id, school_or_partner_name, pic_name, pic_phone, ticket_quantity, checked_in_count, agreed_amount, payment_status, notes"
    )
    .eq("partner_code", code)
    .maybeSingle();

  if (partnerData) {
    const [sessionRes, tierRes] = await Promise.all([
      admin
        .from("event_sessions")
        .select("id, event_id, session_name")
        .eq("id", partnerData.session_id)
        .maybeSingle(),
      admin
        .from("ticket_tiers")
        .select("id, name")
        .eq("id", partnerData.tier_id)
        .maybeSingle(),
    ]);

    const eventRes = sessionRes.data
      ? await admin
          .from("events")
          .select("id, title")
          .eq("id", sessionRes.data.event_id)
          .maybeSingle()
      : { data: null };

    const sessionLabel = sessionRes.data
      ? `${eventRes.data?.title ?? "Pementasan"} · ${sessionRes.data.session_name}`
      : "Sesi tidak diketahui";
    const tierName = tierRes.data?.name ?? "Kategori Mitra";
    const remaining = Math.max(
      0,
      partnerData.ticket_quantity - partnerData.checked_in_count
    );
    const sessionMatch = partnerData.session_id === sessionId;

    let indicator: "green" | "yellow" | "red" = "green";
    let message = "Master QR kolektif siap digunakan untuk check-in.";

    if (!sessionMatch) {
      indicator = "red";
      message = `Master QR ini terdaftar untuk ${sessionLabel}, bukan sesi aktif yang dipilih.`;
    } else if (remaining <= 0) {
      indicator = "red";
      message = `Kuota kolektif ${partnerData.school_or_partner_name} sudah habis masuk (${partnerData.checked_in_count}/${partnerData.ticket_quantity}).`;
    } else if (partnerData.payment_status !== "paid") {
      indicator = "yellow";
      message = `Status pembayaran mitra: ${paymentStatusLabel(partnerData.payment_status)}. Tetap dapat dikonfirmasi masuk sesuai kebijaksanaan panitia.`;
    }

    return {
      found: true,
      kind: "partner",
      session_match: sessionMatch,
      indicator,
      message,
      code,
      partner_allocation: {
        id: partnerData.id,
        partner_code: partnerData.partner_code,
        session_id: partnerData.session_id,
        session_label: sessionLabel,
        school_or_partner_name: partnerData.school_or_partner_name,
        pic_name: partnerData.pic_name,
        pic_phone: partnerData.pic_phone,
        tier_name: tierName,
        ticket_quantity: partnerData.ticket_quantity,
        checked_in_count: partnerData.checked_in_count,
        remaining,
        payment_status: partnerData.payment_status,
        agreed_amount: partnerData.agreed_amount,
        notes: partnerData.notes,
      },
    };
  }

  // 2. Cek Tiket Satuan (Publik / OTS / Undangan)
  const { data: ticketData } = await admin
    .from("tickets")
    .select(
      "id, ticket_code, session_id, tier_id, source_type, holder_name, holder_institution, is_checked_in, checked_in_at"
    )
    .eq("ticket_code", code)
    .maybeSingle();

  if (ticketData) {
    const [sessionRes, tierRes] = await Promise.all([
      admin
        .from("event_sessions")
        .select("id, event_id, session_name")
        .eq("id", ticketData.session_id)
        .maybeSingle(),
      ticketData.tier_id
        ? admin
            .from("ticket_tiers")
            .select("id, name")
            .eq("id", ticketData.tier_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const eventRes = sessionRes.data
      ? await admin
          .from("events")
          .select("id, title")
          .eq("id", sessionRes.data.event_id)
          .maybeSingle()
      : { data: null };

    const sessionLabel = sessionRes.data
      ? `${eventRes.data?.title ?? "Pementasan"} · ${sessionRes.data.session_name}`
      : "Sesi tidak diketahui";
    const tierName = tierRes.data?.name ?? "Undangan / Umum";
    const sessionMatch = ticketData.session_id === sessionId;

    let indicator: "green" | "yellow" | "red" = "green";
    let message = "Tiket satuan valid dan belum check-in.";

    if (!sessionMatch) {
      indicator = "red";
      message = `Tiket ini terdaftar untuk ${sessionLabel}, bukan sesi yang sedang dibuka.`;
    } else if (ticketData.is_checked_in) {
      indicator = "yellow";
      message = "Tiket sudah pernah check-in sebelumnya.";
    }

    return {
      found: true,
      kind: "single",
      session_match: sessionMatch,
      indicator,
      message,
      code,
      single_ticket: {
        id: ticketData.id,
        ticket_code: ticketData.ticket_code,
        session_id: ticketData.session_id,
        session_label: sessionLabel,
        holder_name: ticketData.holder_name,
        holder_institution: ticketData.holder_institution,
        source_type: ticketData.source_type,
        tier_name: tierName,
        is_checked_in: ticketData.is_checked_in,
        checked_in_at: ticketData.checked_in_at,
      },
    };
  }

  return {
    found: false,
    kind: "unknown",
    session_match: false,
    indicator: "red",
    message: `Kode "${code}" tidak terdaftar di sistem tiket maupun daftar Master QR.`,
    code,
  };
}
