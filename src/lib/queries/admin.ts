/**
 * Query Layer Panel Admin (Server-Only).
 * Menggunakan `createAdminClient()` dan hanya boleh dipanggil setelah melewati
 * `requireAdmin()` atau `requireGateStaff()`.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_APP_SETTINGS } from "@/lib/queries/public";
import type {
  AdminUser,
  AppSettings,
  BookingStatus,
  Event,
  EventSession,
  Production,
  TicketTier,
} from "@/types/database";

export interface AdminSessionSummary {
  eventId: string;
  eventTitle: string;
  eventSlug: string;
  sessionId: string;
  sessionName: string;
  sessionDatetime: string;
  totalQuota: number;
  reservedCount: number;
  soldCount: number;
  partnerCount: number;
  remainingQuota: number;
  openTiersCount: number;
}

export interface AdminRecentWaitingBooking {
  id: string;
  booking_code: string;
  customer_name: string;
  quantity: number;
  total_amount: number;
  created_at: string;
  event_title: string;
  session_name: string;
}

export interface AdminDashboardData {
  metrics: {
    publicTicketsSold: number;
    otsTicketsSold: number;
    partnerTicketsAllocated: number;
    invitationTicketsCount: number;
    waitingVerificationCount: number;
    pendingPaymentCount: number;
    verifiedPublicOtsRevenue: number;
    verifiedPartnerRevenue: number;
    totalVerifiedRevenue: number;
    totalCheckedInCount: number;
  };
  activeSessions: AdminSessionSummary[];
  recentWaitingBookings: AdminRecentWaitingBooking[];
  integrationStatus: {
    hasDriveApiKey: boolean;
    driveRootFolderId: string | null;
    hasYoutubeApiKey: boolean;
    youtubePlaylistCount: number;
  };
}

export interface AdminEventSessionWithTiers extends EventSession {
  ticket_tiers: TicketTier[];
}

export interface AdminEventWithRelations extends Event {
  event_sessions: AdminEventSessionWithTiers[];
}

export interface AdminEventsData {
  events: AdminEventWithRelations[];
  productions: Array<Pick<Production, "id" | "title" | "year">>;
}

export interface AdminSettingsData {
  settings: AppSettings;
  staffUsers: AdminUser[];
}

interface RawAdminBookingRow {
  id: string;
  booking_code: string;
  channel: "public" | "ots";
  quantity: number;
  customer_name: string;
  total_amount: number;
  status: BookingStatus;
  created_at: string;
  event_sessions: {
    session_name: string;
    events: { title: string } | null;
  } | null;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const admin = createAdminClient();

  try {
    await admin.rpc("expire_pending_bookings");
  } catch {
    // Best-effort lazy expiration
  }

  const [bookingsRes, partnersRes, ticketsRes, eventsRes, settingsRes] =
    await Promise.all([
      admin
        .from("bookings")
        .select(
          `
          id,
          booking_code,
          channel,
          quantity,
          customer_name,
          total_amount,
          status,
          created_at,
          event_sessions (
            session_name,
            events ( title )
          )
        `
        )
        .order("created_at", { ascending: false }),
      admin
        .from("partner_allocations")
        .select("ticket_quantity, checked_in_count, agreed_amount, payment_status"),
      admin.from("tickets").select("source_type, is_checked_in"),
      admin
        .from("events")
        .select(
          `
          id,
          title,
          slug,
          status,
          event_sessions (
            id,
            session_name,
            session_datetime,
            is_active,
            ticket_tiers (
              id,
              quota,
              reserved_count,
              sold_count,
              partner_count,
              is_open
            )
          )
        `
        )
        .eq("status", "published")
        .order("created_at", { ascending: false }),
      admin.from("app_settings").select("*").eq("id", 1).maybeSingle(),
    ]);

  const bookings = (bookingsRes.data ?? []) as unknown as RawAdminBookingRow[];
  const partners = partnersRes.data ?? [];
  const tickets = ticketsRes.data ?? [];
  const settings = settingsRes.data;

  let publicTicketsSold = 0;
  let otsTicketsSold = 0;
  let waitingVerificationCount = 0;
  let pendingPaymentCount = 0;
  let verifiedPublicOtsRevenue = 0;
  const recentWaitingBookings: AdminRecentWaitingBooking[] = [];

  for (const b of bookings) {
    if (b.status === "paid") {
      verifiedPublicOtsRevenue += b.total_amount;
      if (b.channel === "public") {
        publicTicketsSold += b.quantity;
      } else {
        otsTicketsSold += b.quantity;
      }
    } else if (b.status === "waiting_verification") {
      waitingVerificationCount += 1;
      if (recentWaitingBookings.length < 5) {
        recentWaitingBookings.push({
          id: b.id,
          booking_code: b.booking_code,
          customer_name: b.customer_name,
          quantity: b.quantity,
          total_amount: b.total_amount,
          created_at: b.created_at,
          event_title: b.event_sessions?.events?.title ?? "Pementasan",
          session_name: b.event_sessions?.session_name ?? "-",
        });
      }
    } else if (b.status === "pending" || b.status === "rejected") {
      pendingPaymentCount += 1;
    }
  }

  let partnerTicketsAllocated = 0;
  let verifiedPartnerRevenue = 0;
  let partnerCheckedIn = 0;
  for (const p of partners) {
    partnerTicketsAllocated += p.ticket_quantity;
    partnerCheckedIn += p.checked_in_count;
    if (p.payment_status === "paid") {
      verifiedPartnerRevenue += p.agreed_amount;
    }
  }

  let invitationTicketsCount = 0;
  let individualCheckedIn = 0;
  for (const t of tickets) {
    if (t.source_type === "invitation") {
      invitationTicketsCount += 1;
    }
    if (t.is_checked_in) {
      individualCheckedIn += 1;
    }
  }

  const activeSessions: AdminSessionSummary[] = [];
  const publishedEvents = (eventsRes.data ?? []) as unknown as Array<{
    id: string;
    title: string;
    slug: string;
    event_sessions: Array<{
      id: string;
      session_name: string;
      session_datetime: string;
      is_active: boolean;
      ticket_tiers: Array<{
        id: string;
        quota: number;
        reserved_count: number;
        sold_count: number;
        partner_count: number;
        is_open: boolean;
      }>;
    }>;
  }>;

  for (const ev of publishedEvents) {
    for (const sess of ev.event_sessions ?? []) {
      if (!sess.is_active) continue;
      let totalQuota = 0;
      let reservedCount = 0;
      let soldCount = 0;
      let partnerCount = 0;
      let openTiersCount = 0;

      for (const tier of sess.ticket_tiers ?? []) {
        if (!tier.is_open) continue;
        totalQuota += tier.quota;
        reservedCount += tier.reserved_count;
        soldCount += tier.sold_count;
        partnerCount += tier.partner_count;
        openTiersCount += 1;
      }

      const usedQuota = reservedCount + soldCount + partnerCount;
      activeSessions.push({
        eventId: ev.id,
        eventTitle: ev.title,
        eventSlug: ev.slug,
        sessionId: sess.id,
        sessionName: sess.session_name,
        sessionDatetime: sess.session_datetime,
        totalQuota,
        reservedCount,
        soldCount,
        partnerCount,
        remainingQuota: Math.max(0, totalQuota - usedQuota),
        openTiersCount,
      });
    }
  }

  activeSessions.sort(
    (a, b) =>
      new Date(a.sessionDatetime).getTime() - new Date(b.sessionDatetime).getTime()
  );

  const driveKey = process.env.GOOGLE_DRIVE_API_KEY?.trim() ?? "";
  const youtubeKey = process.env.YOUTUBE_API_KEY?.trim() ?? "";
  const playlistIds = normalizeStringArray(settings?.youtube_playlist_ids);
  const envPlaylistIds = (process.env.YOUTUBE_PLAYLIST_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && s !== "PLxxxxxxxxxxxxxx");

  return {
    metrics: {
      publicTicketsSold,
      otsTicketsSold,
      partnerTicketsAllocated,
      invitationTicketsCount,
      waitingVerificationCount,
      pendingPaymentCount,
      verifiedPublicOtsRevenue,
      verifiedPartnerRevenue,
      totalVerifiedRevenue: verifiedPublicOtsRevenue + verifiedPartnerRevenue,
      totalCheckedInCount: individualCheckedIn + partnerCheckedIn,
    },
    activeSessions,
    recentWaitingBookings,
    integrationStatus: {
      hasDriveApiKey: Boolean(driveKey && driveKey !== "your-google-drive-api-key"),
      driveRootFolderId:
        settings?.drive_root_folder_id ||
        process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID ||
        null,
      hasYoutubeApiKey: Boolean(youtubeKey && youtubeKey !== "your-youtube-api-key"),
      youtubePlaylistCount:
        playlistIds.length > 0 ? playlistIds.length : envPlaylistIds.length,
    },
  };
}

export async function getAdminEventsData(): Promise<AdminEventsData> {
  const admin = createAdminClient();

  try {
    await admin.rpc("expire_pending_bookings");
  } catch {
    // Best-effort lazy expiration
  }

  const [eventsRes, productionsRes] = await Promise.all([
    admin
      .from("events")
      .select(
        `
        id,
        title,
        slug,
        synopsis,
        director,
        poster_url,
        venue,
        status,
        production_id,
        created_at,
        event_sessions (
          id,
          event_id,
          session_name,
          session_datetime,
          is_active,
          created_at,
          ticket_tiers (
            id,
            session_id,
            name,
            price,
            quota,
            reserved_count,
            sold_count,
            partner_count,
            is_open,
            created_at
          )
        )
      `
      )
      .order("created_at", { ascending: false }),
    admin
      .from("productions")
      .select("id, title, year")
      .order("year", { ascending: false })
      .order("title", { ascending: true }),
  ]);

  const rawEvents = (eventsRes.data ?? []) as unknown as AdminEventWithRelations[];
  const events: AdminEventWithRelations[] = rawEvents.map((ev) => ({
    ...ev,
    event_sessions: [...(ev.event_sessions ?? [])]
      .sort(
        (a, b) =>
          new Date(a.session_datetime).getTime() - new Date(b.session_datetime).getTime()
      )
      .map((sess) => ({
        ...sess,
        ticket_tiers: [...(sess.ticket_tiers ?? [])].sort(
          (a, b) => a.price - b.price || a.name.localeCompare(b.name)
        ),
      })),
  }));

  return {
    events,
    productions: productionsRes.data ?? [],
  };
}

export async function getAdminSettingsData(): Promise<AdminSettingsData> {
  const admin = createAdminClient();

  const [settingsRes, staffRes] = await Promise.all([
    admin.from("app_settings").select("*").eq("id", 1).maybeSingle(),
    admin
      .from("admin_users")
      .select("*")
      .order("role", { ascending: true })
      .order("created_at", { ascending: false }),
  ]);

  const settings: AppSettings = settingsRes.data
    ? {
        ...DEFAULT_APP_SETTINGS,
        ...settingsRes.data,
        youtube_playlist_ids: normalizeStringArray(
          settingsRes.data.youtube_playlist_ids
        ),
        organization_period:
          typeof settingsRes.data.organization_period === "string" &&
          settingsRes.data.organization_period.trim()
            ? settingsRes.data.organization_period.trim()
            : DEFAULT_APP_SETTINGS.organization_period,
        vision_text:
          typeof settingsRes.data.vision_text === "string" &&
          settingsRes.data.vision_text.trim()
            ? settingsRes.data.vision_text.trim()
            : DEFAULT_APP_SETTINGS.vision_text,
        mission_items: (() => {
          const items = normalizeStringArray(settingsRes.data.mission_items);
          return items.length > 0 ? items : DEFAULT_APP_SETTINGS.mission_items;
        })(),
      }
    : DEFAULT_APP_SETTINGS;

  return {
    settings,
    staffUsers: staffRes.data ?? [],
  };
}

import { generateTicketQrDataUrl } from "@/lib/utils/qrcode";
import type {
  Announcement,
  BookingChannel,
  PartnerAllocation,
  PartnerCheckinLog,
  PartnerPaymentStatus,
  TeamMember,
  TicketSourceType,
} from "@/types/database";

// Query pesanan, OTS, mitra, undangan, dan konten

export interface AdminOrderRow {
  id: string;
  booking_code: string;
  access_token: string;
  session_id: string;
  tier_id: string;
  channel: BookingChannel;
  quantity: number;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  institution: string;
  attendee_names: string[];
  unique_code: number;
  total_amount: number;
  coupon_code: string | null;
  coupon_label: string | null;
  unit_price: number | null;
  discount_amount: number;
  has_payment_proof: boolean;
  rejection_reason: string | null;
  status: BookingStatus;
  expires_at: string | null;
  verified_at: string | null;
  created_at: string;
  event_title: string;
  session_name: string;
  session_datetime: string;
  tier_name: string;
  tickets: Array<{
    id: string;
    ticket_code: string;
    holder_name: string;
    is_checked_in: boolean;
  }>;
}

export interface AdminSessionTierOption {
  session_id: string;
  event_id: string;
  event_title: string;
  event_status: string;
  venue: string;
  session_name: string;
  session_datetime: string;
  is_active: boolean;
  tiers: Array<{
    id: string;
    name: string;
    price: number;
    quota: number;
    remaining_quota: number;
    is_open: boolean;
  }>;
}

export interface AdminActiveCouponOption {
  id: string;
  code: string;
  label: string;
  discount_type: "fixed_price" | "amount_off" | "percent_off";
  discount_value: number;
  event_id: string | null;
}

export interface AdminOrdersData {
  orders: AdminOrderRow[];
  sessionOptions: AdminSessionTierOption[];
  activeCoupons: AdminActiveCouponOption[];
}

interface RawOrderQueryRow {
  id: string;
  booking_code: string;
  access_token: string;
  session_id: string;
  tier_id: string;
  channel: BookingChannel;
  quantity: number;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  institution: string;
  attendee_names: unknown;
  unique_code: number;
  total_amount: number;
  coupon_code: string | null;
  coupon_label: string | null;
  unit_price: number | null;
  discount_amount: number | null;
  payment_proof_path: string | null;
  rejection_reason: string | null;
  status: BookingStatus;
  expires_at: string | null;
  verified_at: string | null;
  created_at: string;
  event_sessions: {
    session_name: string;
    session_datetime: string;
    events: { title: string } | null;
  } | null;
  ticket_tiers: { name: string } | null;
  tickets: Array<{
    id: string;
    ticket_code: string;
    holder_name: string;
    is_checked_in: boolean;
  }> | null;
}

async function getAdminSessionOptions(): Promise<AdminSessionTierOption[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("events")
    .select(
      `
      id,
      title,
      venue,
      status,
      event_sessions (
        id,
        session_name,
        session_datetime,
        is_active,
        ticket_tiers (
          id,
          name,
          price,
          quota,
          reserved_count,
          sold_count,
          partner_count,
          is_open
        )
      )
    `
    )
    .order("created_at", { ascending: false });

  const events = (data ?? []) as unknown as Array<{
    id: string;
    title: string;
    venue: string;
    status: string;
    event_sessions: Array<{
      id: string;
      session_name: string;
      session_datetime: string;
      is_active: boolean;
      ticket_tiers: Array<{
        id: string;
        name: string;
        price: number;
        quota: number;
        reserved_count: number;
        sold_count: number;
        partner_count: number;
        is_open: boolean;
      }>;
    }>;
  }>;

  const options: AdminSessionTierOption[] = [];
  for (const ev of events) {
    for (const sess of ev.event_sessions ?? []) {
      options.push({
        session_id: sess.id,
        event_id: ev.id,
        event_title: ev.title,
        event_status: ev.status,
        venue: ev.venue,
        session_name: sess.session_name,
        session_datetime: sess.session_datetime,
        is_active: sess.is_active,
        tiers: (sess.ticket_tiers ?? []).map((t) => ({
          id: t.id,
          name: t.name,
          price: t.price,
          quota: t.quota,
          remaining_quota: Math.max(
            0,
            t.quota - (t.reserved_count + t.sold_count + t.partner_count)
          ),
          is_open: t.is_open,
        })),
      });
    }
  }

  return options.sort(
    (a, b) =>
      new Date(b.session_datetime).getTime() - new Date(a.session_datetime).getTime()
  );
}

export async function getAdminOrdersData(): Promise<AdminOrdersData> {
  const admin = createAdminClient();
  try {
    await admin.rpc("expire_pending_bookings");
  } catch {
    // Best-effort lazy expiration
  }

  const [ordersRes, sessionOptions, couponsRes] = await Promise.all([
    admin
      .from("bookings")
      .select(
        `
        id,
        booking_code,
        access_token,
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
        coupon_code,
        coupon_label,
        unit_price,
        discount_amount,
        payment_proof_path,
        rejection_reason,
        status,
        expires_at,
        verified_at,
        created_at,
        event_sessions (
          session_name,
          session_datetime,
          events ( title )
        ),
        ticket_tiers ( name ),
        tickets (
          id,
          ticket_code,
          holder_name,
          is_checked_in
        )
      `
      )
      .order("created_at", { ascending: false }),
    getAdminSessionOptions(),
    admin
      .from("ticket_coupons")
      .select("id, code, label, discount_type, discount_value, event_id")
      .eq("is_active", true)
      .order("created_at", { ascending: false }),
  ]);

  const rawOrders = (ordersRes.data ?? []) as unknown as RawOrderQueryRow[];
  const orders: AdminOrderRow[] = rawOrders.map((o) => ({
    id: o.id,
    booking_code: o.booking_code,
    access_token: o.access_token,
    session_id: o.session_id,
    tier_id: o.tier_id,
    channel: o.channel,
    quantity: o.quantity,
    customer_name: o.customer_name,
    customer_phone: o.customer_phone,
    customer_email: o.customer_email,
    institution: o.institution,
    attendee_names: normalizeStringArray(o.attendee_names),
    unique_code: o.unique_code,
    total_amount: o.total_amount,
    coupon_code: o.coupon_code ?? null,
    coupon_label: o.coupon_label ?? null,
    unit_price: o.unit_price ?? null,
    discount_amount: o.discount_amount ?? 0,
    has_payment_proof: Boolean(o.payment_proof_path),
    rejection_reason: o.rejection_reason,
    status: o.status,
    expires_at: o.expires_at,
    verified_at: o.verified_at,
    created_at: o.created_at,
    event_title: o.event_sessions?.events?.title ?? "Pementasan",
    session_name: o.event_sessions?.session_name ?? "-",
    session_datetime: o.event_sessions?.session_datetime ?? o.created_at,
    tier_name: o.ticket_tiers?.name ?? "-",
    tickets: o.tickets ?? [],
  }));

  const activeCoupons = (couponsRes.data ?? []) as AdminActiveCouponOption[];

  return { orders, sessionOptions, activeCoupons };
}

export interface AdminPartnerRow extends PartnerAllocation {
  event_title: string;
  venue: string;
  session_name: string;
  session_datetime: string;
  tier_name: string;
  qr_data_url: string;
  logs: PartnerCheckinLog[];
}

export interface AdminPartnersData {
  partners: AdminPartnerRow[];
  sessionOptions: AdminSessionTierOption[];
}

interface RawPartnerQueryRow extends PartnerAllocation {
  event_sessions: {
    session_name: string;
    session_datetime: string;
    events: { title: string; venue: string } | null;
  } | null;
  ticket_tiers: { name: string } | null;
  partner_checkin_logs: PartnerCheckinLog[] | null;
}

export async function getAdminPartnersData(): Promise<AdminPartnersData> {
  const admin = createAdminClient();
  try {
    await admin.rpc("expire_pending_bookings");
  } catch {
    // Best-effort lazy expiration
  }

  const [partnersRes, sessionOptions] = await Promise.all([
    admin
      .from("partner_allocations")
      .select(
        `
        *,
        event_sessions (
          session_name,
          session_datetime,
          events ( title, venue )
        ),
        ticket_tiers ( name ),
        partner_checkin_logs (
          id,
          partner_allocation_id,
          quantity_entered,
          scanned_by,
          checked_in_at
        )
      `
      )
      .order("created_at", { ascending: false }),
    getAdminSessionOptions(),
  ]);

  const rawPartners = (partnersRes.data ?? []) as unknown as RawPartnerQueryRow[];
  const partners = await Promise.all(
    rawPartners.map(async (p) => {
      const qrDataUrl = await generateTicketQrDataUrl(p.partner_code, {
        width: 420,
        margin: 4,
      });

      return {
        id: p.id,
        partner_code: p.partner_code,
        session_id: p.session_id,
        tier_id: p.tier_id,
        school_or_partner_name: p.school_or_partner_name,
        pic_name: p.pic_name,
        pic_phone: p.pic_phone,
        ticket_quantity: p.ticket_quantity,
        checked_in_count: p.checked_in_count,
        agreed_amount: p.agreed_amount,
        payment_status: p.payment_status as PartnerPaymentStatus,
        notes: p.notes,
        created_at: p.created_at,
        event_title: p.event_sessions?.events?.title ?? "Pementasan",
        venue: p.event_sessions?.events?.venue ?? "Gedung Kesenian",
        session_name: p.event_sessions?.session_name ?? "-",
        session_datetime: p.event_sessions?.session_datetime ?? p.created_at,
        tier_name: p.ticket_tiers?.name ?? "-",
        qr_data_url: qrDataUrl,
        logs: [...(p.partner_checkin_logs ?? [])].sort(
          (a, b) =>
            new Date(b.checked_in_at).getTime() -
            new Date(a.checked_in_at).getTime()
        ),
      } satisfies AdminPartnerRow;
    })
  );

  return { partners, sessionOptions };
}

export interface AdminInvitationRow {
  id: string;
  ticket_code: string;
  session_id: string;
  source_type: TicketSourceType;
  holder_name: string;
  holder_institution: string;
  is_checked_in: boolean;
  checked_in_at: string | null;
  created_at: string;
  event_title: string;
  director: string;
  venue: string;
  session_name: string;
  session_datetime: string;
  qr_data_url: string;
}

export interface AdminInvitationsData {
  invitations: AdminInvitationRow[];
  sessionOptions: AdminSessionTierOption[];
}

interface RawInvitationQueryRow {
  id: string;
  ticket_code: string;
  session_id: string;
  source_type: TicketSourceType;
  holder_name: string;
  holder_institution: string;
  is_checked_in: boolean;
  checked_in_at: string | null;
  created_at: string;
  event_sessions: {
    session_name: string;
    session_datetime: string;
    events: { title: string; director: string; venue: string } | null;
  } | null;
}

export async function getAdminInvitationsData(): Promise<AdminInvitationsData> {
  const admin = createAdminClient();
  const [invRes, sessionOptions] = await Promise.all([
    admin
      .from("tickets")
      .select(
        `
        id,
        ticket_code,
        session_id,
        source_type,
        holder_name,
        holder_institution,
        is_checked_in,
        checked_in_at,
        created_at,
        event_sessions (
          session_name,
          session_datetime,
          events ( title, director, venue )
        )
      `
      )
      .eq("source_type", "invitation")
      .order("created_at", { ascending: false }),
    getAdminSessionOptions(),
  ]);

  const rawList = (invRes.data ?? []) as unknown as RawInvitationQueryRow[];
  const invitations = await Promise.all(
    rawList.map(async (item) => ({
      id: item.id,
      ticket_code: item.ticket_code,
      session_id: item.session_id,
      source_type: item.source_type,
      holder_name: item.holder_name,
      holder_institution: item.holder_institution,
      is_checked_in: item.is_checked_in,
      checked_in_at: item.checked_in_at,
      created_at: item.created_at,
      event_title: item.event_sessions?.events?.title ?? "Pementasan",
      director: item.event_sessions?.events?.director ?? "",
      venue: item.event_sessions?.events?.venue ?? "Gedung Kesenian",
      session_name: item.event_sessions?.session_name ?? "-",
      session_datetime: item.event_sessions?.session_datetime ?? item.created_at,
      qr_data_url: await generateTicketQrDataUrl(item.ticket_code, {
        width: 420,
        margin: 4,
      }),
    }))
  );

  return { invitations, sessionOptions };
}

export interface AdminVisionMissionData {
  organization_period: string;
  vision_text: string;
  mission_items: string[];
}

export interface AdminContentData {
  productions: Production[];
  teamMembers: TeamMember[];
  announcements: Announcement[];
  visionMission: AdminVisionMissionData;
}

export async function getAdminContentData(): Promise<AdminContentData> {
  const admin = createAdminClient();
  const [prodRes, teamRes, annRes, settingsRes] = await Promise.all([
    admin
      .from("productions")
      .select("*")
      .order("year", { ascending: false })
      .order("created_at", { ascending: false }),
    admin
      .from("team_members")
      .select("*")
      .order("period_label", { ascending: false })
      .order("dimension", { ascending: true })
      .order("display_order", { ascending: true })
      .order("name", { ascending: true }),
    admin
      .from("announcements")
      .select("*")
      .order("published_at", { ascending: false }),
    admin
      .from("app_settings")
      .select("organization_period, vision_text, mission_items")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  const rawSettings = settingsRes.data;
  const parsedMissions = normalizeStringArray(rawSettings?.mission_items);

  return {
    productions: (prodRes.data ?? []).map((row) => ({
      ...row,
      documentation_images: normalizeStringArray(row.documentation_images),
    })),
    teamMembers: (teamRes.data ?? []).map((row) => ({
      ...row,
      entry_type: row.entry_type === "group" ? "group" : "individual",
      group_members: normalizeStringArray(row.group_members),
      photo_focus_x:
        typeof row.photo_focus_x === "number" ? row.photo_focus_x : 50,
      photo_focus_y:
        typeof row.photo_focus_y === "number" ? row.photo_focus_y : 22,
    })),
    announcements: annRes.data ?? [],
    visionMission: {
      organization_period:
        rawSettings?.organization_period?.trim() ||
        DEFAULT_APP_SETTINGS.organization_period,
      vision_text:
        rawSettings?.vision_text?.trim() || DEFAULT_APP_SETTINGS.vision_text,
      mission_items:
        parsedMissions.length > 0
          ? parsedMissions
          : DEFAULT_APP_SETTINGS.mission_items,
    },
  };
}
