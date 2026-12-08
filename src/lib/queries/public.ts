import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  Announcement,
  AppSettings,
  Database,
  Event,
  EventSession,
  Production,
  ProgramCategory,
  TeamMember,
  TicketTier,
} from "@/types/database";
import { ORGANIZATION_IDENTITY, VISION_MISSION } from "@/data/organization";

// Konstanta dan tipe turunan publik

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 1,
  bank_name: "",
  account_number: "",
  account_holder: ORGANIZATION_IDENTITY.name,
  qris_image_url: null,
  join_cta_label: "Mari Bergabung!",
  join_cta_url: ORGANIZATION_IDENTITY.humasWhatsappUrl,
  join_cta_description:
    "Terbuka bagi mahasiswa Universitas Siliwangi yang ingin berproses, belajar teater, sastra, dan musik panggung bersama UKM Teater 28.",
  drive_root_folder_id: null,
  youtube_playlist_ids: [],
  organization_period: "2025/2026",
  vision_text: VISION_MISSION.vision,
  mission_items: [...VISION_MISSION.missions],
  updated_at: new Date(0).toISOString(),
};

export interface TicketTierWithRemaining extends TicketTier {
  remaining_quota: number;
}

export interface EventSessionWithTiers extends EventSession {
  tiers: TicketTierWithRemaining[];
  remaining_quota: number;
  has_open_tiers: boolean;
}

export interface EventWithSessions extends Event {
  sessions: EventSessionWithTiers[];
  total_remaining_quota: number;
  has_open_tiers: boolean;
  next_session_datetime: string | null;
}

export interface HomePageData {
  activeEvent: EventWithSessions | null;
  featuredProductions: Production[];
  announcements: Announcement[];
  settings: AppSettings;
}

interface RawEventRow extends Event {
  event_sessions: Array<
    EventSession & {
      ticket_tiers: TicketTier[] | null;
    }
  > | null;
}

// Anon client tanpa cookies() agar aman untuk RLS publik dan Next.js cacheComponents

function getPublicSupabaseClient(): SupabaseClient<Database> | null {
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

function normalizeEventRow(raw: RawEventRow): EventWithSessions {
  const sessions: EventSessionWithTiers[] = (raw.event_sessions ?? [])
    .filter((session) => session.is_active)
    .sort(
      (a, b) =>
        new Date(a.session_datetime).getTime() - new Date(b.session_datetime).getTime()
    )
    .map((session) => {
      const tiers: TicketTierWithRemaining[] = (session.ticket_tiers ?? [])
        .map((tier) => {
          const remaining = Math.max(
            0,
            tier.quota - (tier.reserved_count + tier.sold_count + tier.partner_count)
          );
          return {
            ...tier,
            remaining_quota: remaining,
          };
        })
        .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));

      const sessionRemaining = tiers
        .filter((tier) => tier.is_open)
        .reduce((sum, tier) => sum + tier.remaining_quota, 0);
      const hasOpenTiers = tiers.some((tier) => tier.is_open && tier.remaining_quota > 0);

      return {
        id: session.id,
        event_id: session.event_id,
        session_name: session.session_name,
        session_datetime: session.session_datetime,
        is_active: session.is_active,
        created_at: session.created_at,
        tiers,
        remaining_quota: sessionRemaining,
        has_open_tiers: hasOpenTiers,
      };
    });

  const nowMs = Date.now();
  const upcomingSession =
    sessions.find((s) => new Date(s.session_datetime).getTime() >= nowMs) ?? sessions[0];

  const totalRemaining = sessions.reduce((sum, s) => sum + s.remaining_quota, 0);
  const hasOpenTiers = sessions.some((s) => s.has_open_tiers);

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
    total_remaining_quota: totalRemaining,
    has_open_tiers: hasOpenTiers,
    next_session_datetime: upcomingSession ? upcomingSession.session_datetime : null,
  };
}

// Query publik server-side

export async function getAppSettings(): Promise<AppSettings> {
  const supabase = getPublicSupabaseClient();
  if (!supabase) return DEFAULT_APP_SETTINGS;

  try {
    const { data, error } = await supabase
      .from("app_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error || !data) {
      return DEFAULT_APP_SETTINGS;
    }

    const missionItems = normalizeStringArray(data.mission_items);
    return {
      ...DEFAULT_APP_SETTINGS,
      ...data,
      youtube_playlist_ids: normalizeStringArray(data.youtube_playlist_ids),
      organization_period:
        typeof data.organization_period === "string" &&
        data.organization_period.trim()
          ? data.organization_period.trim()
          : DEFAULT_APP_SETTINGS.organization_period,
      vision_text:
        typeof data.vision_text === "string" && data.vision_text.trim()
          ? data.vision_text.trim()
          : DEFAULT_APP_SETTINGS.vision_text,
      mission_items:
        missionItems.length > 0
          ? missionItems
          : DEFAULT_APP_SETTINGS.mission_items,
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

/**
 * Mengambil 1 pementasan aktif untuk mode adaptif Beranda (dan penanda header).
 * Menjalankan `expire_pending_bookings()` secara best-effort terlebih dahulu
 * agar sisa kuota selalu akurat.
 */
export async function getActiveTicketingEvent(): Promise<EventWithSessions | null> {
  const supabase = getPublicSupabaseClient();
  if (!supabase) return null;

  try {
    await createAdminClient().rpc("expire_pending_bookings");
  } catch {
    // Abaikan jika fungsi belum termigrasi atau koneksi terganggu; tetap lanjut query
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
      .eq("status", "published")
      .order("created_at", { ascending: false });

    if (error || !data || data.length === 0) {
      return null;
    }

    const normalized = (data as unknown as RawEventRow[])
      .map(normalizeEventRow)
      .filter((event) => event.sessions.length > 0);

    if (normalized.length === 0) return null;

    const nowMs = Date.now();
    // Prioritaskan event dengan sesi aktif terdekat yang masih memiliki tier terbuka
    const sorted = [...normalized].sort((a, b) => {
      if (a.has_open_tiers !== b.has_open_tiers) {
        return a.has_open_tiers ? -1 : 1;
      }
      const aTime = a.next_session_datetime ? new Date(a.next_session_datetime).getTime() : Infinity;
      const bTime = b.next_session_datetime ? new Date(b.next_session_datetime).getTime() : Infinity;
      const aUpcoming = aTime >= nowMs;
      const bUpcoming = bTime >= nowMs;
      if (aUpcoming !== bUpcoming) {
        return aUpcoming ? -1 : 1;
      }
      return aTime - bTime;
    });

    return sorted[0] ?? null;
  } catch {
    return null;
  }
}

export async function getPublishedEvents(): Promise<EventWithSessions[]> {
  const supabase = getPublicSupabaseClient();
  if (!supabase) return [];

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
      .in("status", ["published", "closed"])
      .order("created_at", { ascending: false });

    if (error || !data) return [];

    return (data as unknown as RawEventRow[]).map(normalizeEventRow);
  } catch {
    return [];
  }
}

export interface GetProductionsOptions {
  category?: ProgramCategory;
  featuredOnly?: boolean;
  limit?: number;
}

export async function getProductions(
  options: GetProductionsOptions = {}
): Promise<Production[]> {
  const supabase = getPublicSupabaseClient();
  if (!supabase) return [];

  try {
    let query = supabase
      .from("productions")
      .select("*")
      .order("year", { ascending: false })
      .order("created_at", { ascending: false });

    if (options.category) {
      query = query.eq("program_category", options.category);
    }

    if (options.featuredOnly) {
      query = query.eq("is_featured", true);
    }

    if (options.limit && options.limit > 0) {
      query = query.limit(options.limit);
    }

    const { data, error } = await query;
    if (error || !data) return [];

    return data.map((row) => ({
      ...row,
      documentation_images: normalizeStringArray(row.documentation_images),
    }));
  } catch {
    return [];
  }
}

export async function getProductionBySlug(slug: string): Promise<Production | null> {
  const supabase = getPublicSupabaseClient();
  if (!supabase || !slug.trim()) return null;

  try {
    const { data, error } = await supabase
      .from("productions")
      .select("*")
      .eq("slug", slug.trim())
      .maybeSingle();

    if (error || !data) return null;

    return {
      ...data,
      documentation_images: normalizeStringArray(data.documentation_images),
    };
  } catch {
    return null;
  }
}

export async function getTeamMembers(periodLabel = "2025/2026"): Promise<TeamMember[]> {
  const supabase = getPublicSupabaseClient();
  if (!supabase) return [];

  try {
    const { data, error } = await supabase
      .from("team_members")
      .select("*")
      .eq("period_label", periodLabel)
      .order("display_order", { ascending: true })
      .order("name", { ascending: true });

    if (error || !data) return [];
    return data.map((row) => ({
      ...row,
      entry_type: row.entry_type === "group" ? "group" : "individual",
      group_members: normalizeStringArray(row.group_members),
      photo_focus_x:
        typeof row.photo_focus_x === "number" ? row.photo_focus_x : 50,
      photo_focus_y:
        typeof row.photo_focus_y === "number" ? row.photo_focus_y : 22,
    }));
  } catch {
    return [];
  }
}

export async function getActiveAnnouncements(limit?: number): Promise<Announcement[]> {
  const supabase = getPublicSupabaseClient();
  if (!supabase) return [];

  try {
    let query = supabase
      .from("announcements")
      .select("*")
      .eq("is_active", true)
      .order("published_at", { ascending: false });

    if (limit && limit > 0) {
      query = query.limit(limit);
    }

    const { data, error } = await query;
    if (error || !data) return [];
    return data;
  } catch {
    return [];
  }
}

export async function getHomePageData(): Promise<HomePageData> {
  const [activeEvent, featuredProductions, announcements, settings] = await Promise.all([
    getActiveTicketingEvent(),
    getProductions({ featuredOnly: true, limit: 4 }),
    getActiveAnnouncements(4),
    getAppSettings(),
  ]);

  return {
    activeEvent,
    featuredProductions,
    announcements,
    settings,
  };
}
