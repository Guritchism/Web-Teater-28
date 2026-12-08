/**
 * Query Layer Tiketing Publik (Server-Only).
 * Jangan pernah mengimpor modul ini dari Client Component karena mengakses
 * `createAdminClient()` untuk membaca pesanan berdasarkan `access_token`.
 */
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getAppSettings,
  getPublishedEvents,
  type EventSessionWithTiers,
  type EventWithSessions,
  type TicketTierWithRemaining,
} from "@/lib/queries/public";
import { accessTokenSchema } from "@/lib/validations/ticketing";
import type {
  BookingChannel,
  BookingStatus,
  Database,
  Event,
  EventSession,
  TicketSourceType,
  TicketTier,
} from "@/types/database";

export type {
  EventSessionWithTiers,
  EventWithSessions,
  TicketTierWithRemaining,
};

export interface PublicPaymentInfo {
  bank_name: string;
  account_number: string;
  account_holder: string;
  qris_image_url: string | null;
}

export interface PublicTicketItem {
  id: string;
  ticket_code: string;
  holder_name: string;
  holder_institution: string;
  source_type: TicketSourceType;
  is_checked_in: boolean;
  checked_in_at: string | null;
}

export interface PublicBookingDetail {
  id: string;
  booking_code: string;
  access_token: string;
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
  event: {
    id: string;
    title: string;
    slug: string;
    poster_url: string | null;
    venue: string;
    director: string;
  };
  session: {
    id: string;
    session_name: string;
    session_datetime: string;
  };
  tier: {
    id: string;
    name: string;
    price: number;
  };
  payment_info: PublicPaymentInfo;
  tickets: PublicTicketItem[];
}

interface RawEventRow extends Event {
  event_sessions: Array<
    EventSession & {
      ticket_tiers: TicketTier[] | null;
    }
  > | null;
}

interface RawBookingJoinRow {
  id: string;
  booking_code: string;
  access_token: string;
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
  event_sessions:
    | (Pick<EventSession, "id" | "session_name" | "session_datetime"> & {
        events: Pick<
          Event,
          "id" | "title" | "slug" | "poster_url" | "venue" | "director"
        > | null;
      })
    | null;
  ticket_tiers: Pick<TicketTier, "id" | "name" | "price"> | null;
}

function getAnonSupabaseClient(): SupabaseClient<Database> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (
    !url ||
    !anonKey ||
    url.includes("your-project-id") ||
    anonKey.includes("your-supabase-anon-key")
  ) {
    return null;
  }

  try {
    new URL(url);
  } catch {
    return null;
  }

  return createSupabaseClient<Database>(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

/**
 * Mengambil seluruh pementasan `published` dan `closed` beserta ringkasan sesi
 * dan sisa kuota setelah menjalankan `expire_pending_bookings()` secara best-effort.
 */
export async function getPublicTicketingEvents(): Promise<EventWithSessions[]> {
  const events = await getPublishedEvents();

  return [...events].sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === "published" ? -1 : 1;
    }
    if (a.has_open_tiers !== b.has_open_tiers) {
      return a.has_open_tiers ? -1 : 1;
    }
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

/**
 * Mengambil detail pementasan berdasarkan slug (`published` atau `closed`),
 * seluruh `event_sessions` aktif, dan `ticket_tiers` dengan sisa kuota real-time.
 */
export async function getEventDetailBySlug(
  slug: string
): Promise<EventWithSessions | null> {
  const cleanSlug = slug.trim();
  if (!cleanSlug) return null;

  const supabase = getAnonSupabaseClient();
  if (!supabase) return null;

  try {
    await createAdminClient().rpc("expire_pending_bookings");
  } catch {
    // Best-effort lazy expiration
  }

  try {
    const { data, error } = await supabase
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
      .eq("slug", cleanSlug)
      .in("status", ["published", "closed"])
      .maybeSingle();

    if (error || !data) return null;

    const raw = data as unknown as RawEventRow;
    const sessions: EventSessionWithTiers[] = (raw.event_sessions ?? [])
      .filter((session) => session.is_active)
      .sort(
        (a, b) =>
          new Date(a.session_datetime).getTime() - new Date(b.session_datetime).getTime()
      )
      .map((session) => {
        const tiers: TicketTierWithRemaining[] = (session.ticket_tiers ?? [])
          .map((tier) => ({
            ...tier,
            remaining_quota: Math.max(
              0,
              tier.quota - (tier.reserved_count + tier.sold_count + tier.partner_count)
            ),
          }))
          .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));

        return {
          id: session.id,
          event_id: session.event_id,
          session_name: session.session_name,
          session_datetime: session.session_datetime,
          is_active: session.is_active,
          created_at: session.created_at,
          tiers,
          remaining_quota: tiers
            .filter((t) => t.is_open)
            .reduce((sum, t) => sum + t.remaining_quota, 0),
          has_open_tiers: tiers.some((t) => t.is_open && t.remaining_quota > 0),
        };
      });

    const nowMs = Date.now();
    const upcoming =
      sessions.find((s) => new Date(s.session_datetime).getTime() >= nowMs) ?? sessions[0];

    return {
      id: raw.id,
      title: raw.title,
      slug: raw.slug,
      synopsis: raw.synopsis,
      director: raw.director,
      poster_url: raw.poster_url,
      venue: raw.venue,
      status: raw.status,
      production_id: raw.production_id,
      created_at: raw.created_at,
      sessions,
      total_remaining_quota: sessions.reduce((sum, s) => sum + s.remaining_quota, 0),
      has_open_tiers: sessions.some((s) => s.has_open_tiers),
      next_session_datetime: upcoming ? upcoming.session_datetime : null,
    };
  } catch {
    return null;
  }
}

/**
 * Mengambil detail pesanan pribadi melalui `access_token` (UUID) memakai `admin.ts`.
 * Menjalankan `expire_pending_bookings()` terlebih dahulu, hanya mengembalikan daftar
 * `tickets` apabila `status === 'paid'`, dan tidak pernah mengekspos `payment_proof_path`.
 */
export async function getBookingByAccessToken(
  accessToken: string
): Promise<PublicBookingDetail | null> {
  const tokenCheck = accessTokenSchema.safeParse(accessToken.trim());
  if (!tokenCheck.success) {
    return null;
  }

  let admin: SupabaseClient<Database>;
  try {
    admin = createAdminClient();
  } catch {
    return null;
  }

  try {
    await admin.rpc("expire_pending_bookings");
  } catch {
    // Best-effort lazy expiration
  }

  try {
    const [{ data: bookingRaw, error: bookingError }, settings] = await Promise.all([
      admin
        .from("bookings")
        .select(
          `
          id,
          booking_code,
          access_token,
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
            id,
            session_name,
            session_datetime,
            events (
              id,
              title,
              slug,
              poster_url,
              venue,
              director
            )
          ),
          ticket_tiers (
            id,
            name,
            price
          )
        `
        )
        .eq("access_token", tokenCheck.data)
        .maybeSingle(),
      getAppSettings(),
    ]);

    if (bookingError || !bookingRaw) {
      return null;
    }

    const booking = bookingRaw as unknown as RawBookingJoinRow;
    if (!booking.event_sessions?.events || !booking.ticket_tiers) {
      return null;
    }

    let tickets: PublicTicketItem[] = [];
    if (booking.status === "paid") {
      const { data: ticketRows, error: ticketError } = await admin
        .from("tickets")
        .select(
          "id, ticket_code, holder_name, holder_institution, source_type, is_checked_in, checked_in_at"
        )
        .eq("booking_id", booking.id)
        .order("created_at", { ascending: true });

      if (!ticketError && ticketRows) {
        tickets = ticketRows;
      }
    }

    return {
      id: booking.id,
      booking_code: booking.booking_code,
      access_token: booking.access_token,
      channel: booking.channel,
      quantity: booking.quantity,
      customer_name: booking.customer_name,
      customer_phone: booking.customer_phone,
      customer_email: booking.customer_email,
      institution: booking.institution,
      attendee_names: normalizeStringArray(booking.attendee_names),
      unique_code: booking.unique_code,
      total_amount: booking.total_amount,
      coupon_code: booking.coupon_code ?? null,
      coupon_label: booking.coupon_label ?? null,
      unit_price: booking.unit_price ?? null,
      discount_amount: booking.discount_amount ?? 0,
      has_payment_proof: Boolean(booking.payment_proof_path),
      rejection_reason: booking.rejection_reason,
      status: booking.status,
      expires_at: booking.expires_at,
      verified_at: booking.verified_at,
      created_at: booking.created_at,
      event: {
        id: booking.event_sessions.events.id,
        title: booking.event_sessions.events.title,
        slug: booking.event_sessions.events.slug,
        poster_url: booking.event_sessions.events.poster_url,
        venue: booking.event_sessions.events.venue,
        director: booking.event_sessions.events.director,
      },
      session: {
        id: booking.event_sessions.id,
        session_name: booking.event_sessions.session_name,
        session_datetime: booking.event_sessions.session_datetime,
      },
      tier: {
        id: booking.ticket_tiers.id,
        name: booking.ticket_tiers.name,
        price: booking.ticket_tiers.price,
      },
      payment_info: {
        bank_name: settings.bank_name,
        account_number: settings.account_number,
        account_holder: settings.account_holder,
        qris_image_url: settings.qris_image_url,
      },
      tickets,
    };
  } catch {
    return null;
  }
}
