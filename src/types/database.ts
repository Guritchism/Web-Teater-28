/**
 * TypeScript Database Types untuk Website Resmi & Sistem Tiketing UKM Teater 28
 * Selaras dengan supabase/migrations/001_initial_schema.sql
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// Domain union types

export type AdminRole = "admin" | "gate_officer";
export type EventStatus = "draft" | "published" | "closed";
export type BookingChannel = "public" | "ots";
export type BookingStatus =
  | "pending"
  | "waiting_verification"
  | "rejected"
  | "paid"
  | "expired"
  | "cancelled";
export type PartnerPaymentStatus = "unpaid" | "dp" | "paid";
export type TicketSourceType = "public" | "ots" | "invitation";
export type ProgramCategory =
  | "pentas-keliling"
  | "resital"
  | "sme"
  | "bst"
  | "lainnya";
export type TeamDimension =
  | "inti"
  | "sastra"
  | "musik"
  | "pementasan"
  | "jaringan";
export type TeamEntryType = "individual" | "group";
export type ScannerIndicator = "green" | "yellow" | "red";
export type CouponDiscountType = "fixed_price" | "amount_off" | "percent_off";

// Table row types

export type AdminUser = {
  id: string;
  email: string;
  full_name: string;
  role: AdminRole;
  created_at: string;
};

export type AppSettings = {
  id: number;
  bank_name: string;
  account_number: string;
  account_holder: string;
  qris_image_url: string | null;
  join_cta_label: string;
  join_cta_url: string;
  join_cta_description: string;
  drive_root_folder_id: string | null;
  youtube_playlist_ids: string[];
  organization_period: string;
  vision_text: string;
  mission_items: string[];
  updated_at: string;
};

export type Production = {
  id: string;
  title: string;
  slug: string;
  year: number;
  program_category: ProgramCategory;
  synopsis: string;
  credits: Record<string, string | string[]>;
  poster_url: string | null;
  documentation_images: string[];
  youtube_video_id: string | null;
  is_featured: boolean;
  created_at: string;
};

export type TeamMember = {
  id: string;
  name: string;
  role_title: string;
  dimension: TeamDimension;
  entry_type: TeamEntryType;
  group_members: string[];
  photo_url: string | null;
  photo_focus_x: number;
  photo_focus_y: number;
  display_order: number;
  period_label: string;
  created_at: string;
};

export type Announcement = {
  id: string;
  title: string;
  summary: string;
  body: string;
  image_url: string | null;
  published_at: string;
  is_active: boolean;
  created_at: string;
};

export type Event = {
  id: string;
  title: string;
  slug: string;
  synopsis: string;
  director: string;
  poster_url: string | null;
  venue: string;
  status: EventStatus;
  production_id: string | null;
  created_at: string;
};

export type EventSession = {
  id: string;
  event_id: string;
  session_name: string;
  session_datetime: string;
  is_active: boolean;
  created_at: string;
};

export type TicketTier = {
  id: string;
  session_id: string;
  name: string;
  price: number;
  quota: number;
  reserved_count: number;
  sold_count: number;
  partner_count: number;
  is_open: boolean;
  created_at: string;
};

export type TicketCoupon = {
  id: string;
  code: string;
  label: string;
  event_id: string | null;
  discount_type: CouponDiscountType;
  discount_value: number;
  max_uses: number | null;
  used_count: number;
  is_active: boolean;
  expires_at: string | null;
  created_at: string;
};

export type Booking = {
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
  coupon_id?: string | null;
  coupon_code?: string | null;
  coupon_label?: string | null;
  unit_price?: number | null;
  discount_amount?: number;
  unique_code: number;
  total_amount: number;
  payment_proof_path: string | null;
  rejection_reason: string | null;
  status: BookingStatus;
  expires_at: string | null;
  verified_at: string | null;
  created_at: string;
};

export type PartnerAllocation = {
  id: string;
  partner_code: string;
  session_id: string;
  tier_id: string;
  school_or_partner_name: string;
  pic_name: string;
  pic_phone: string;
  ticket_quantity: number;
  checked_in_count: number;
  agreed_amount: number;
  payment_status: PartnerPaymentStatus;
  notes: string | null;
  created_at: string;
};

export type PartnerCheckinLog = {
  id: string;
  partner_allocation_id: string;
  quantity_entered: number;
  scanned_by: string | null;
  checked_in_at: string;
};

export type Ticket = {
  id: string;
  ticket_code: string;
  session_id: string;
  tier_id: string | null;
  source_type: TicketSourceType;
  booking_id: string | null;
  holder_name: string;
  holder_institution: string;
  is_checked_in: boolean;
  checked_in_at: string | null;
  scanned_by: string | null;
  created_at: string;
};

// RPC return types

export type CreatePublicBookingResult = {
  id: string;
  booking_code: string;
  access_token: string;
  unique_code: number;
  total_amount: number;
  unit_price?: number | null;
  discount_amount?: number;
  coupon_code?: string | null;
  coupon_label?: string | null;
  status: BookingStatus;
  expires_at: string;
  attendee_names: string[];
};

export type ApproveBookingResult = {
  booking_id: string;
  booking_code: string;
  status: "paid";
  verified_at: string;
  tickets: Array<{
    id: string;
    ticket_code: string;
    holder_name: string;
    holder_institution: string;
  }>;
};

export type RejectOrCancelBookingResult = {
  booking_id: string;
  booking_code: string;
  status: "rejected" | "cancelled";
  rejection_reason: string | null;
  expires_at: string | null;
};

export type AtomicCheckinTicketResult = {
  ok: boolean;
  code: "VALID" | "INVALID_INPUT" | "NOT_FOUND" | "WRONG_SESSION" | "ALREADY_CHECKED_IN";
  indicator: ScannerIndicator;
  message: string;
  checked_in_at?: string;
  ticket?: {
    id?: string;
    ticket_code: string;
    holder_name: string;
    holder_institution: string;
    source_type: TicketSourceType;
    tier_name: string;
  };
};

export type AtomicCheckinPartnerResult = {
  ok: boolean;
  code:
    | "VALID"
    | "VALID_PAYMENT_PENDING"
    | "INVALID_INPUT"
    | "NOT_FOUND"
    | "WRONG_SESSION"
    | "QUOTA_FULL"
    | "EXCEEDS_REMAINING";
  indicator: ScannerIndicator;
  payment_warning?: boolean;
  message: string;
  log_id?: string;
  quantity_entered?: number;
  partner?: {
    id?: string;
    partner_code: string;
    school_or_partner_name: string;
    pic_name: string;
    tier_name?: string;
    ticket_quantity?: number;
    checked_in_count?: number;
    remaining?: number;
    payment_status?: PartnerPaymentStatus;
  };
};

// Supabase generic database type definition

export type Database = {
  public: {
    Tables: {
      admin_users: {
        Row: AdminUser;
        Insert: Omit<AdminUser, "created_at"> & { created_at?: string };
        Update: Partial<Omit<AdminUser, "id">>;
        Relationships: [];
      };
      app_settings: {
        Row: AppSettings;
        Insert: Partial<AppSettings> & { id?: number };
        Update: Partial<Omit<AppSettings, "id">>;
        Relationships: [];
      };
      productions: {
        Row: Production;
        Insert: Omit<Production, "id" | "created_at" | "synopsis" | "credits" | "documentation_images" | "is_featured"> & {
          id?: string;
          synopsis?: string;
          credits?: Record<string, string | string[]>;
          documentation_images?: string[];
          is_featured?: boolean;
          created_at?: string;
        };
        Update: Partial<Omit<Production, "id">>;
        Relationships: [];
      };
      team_members: {
        Row: TeamMember;
        Insert: Omit<
          TeamMember,
          | "id"
          | "created_at"
          | "display_order"
          | "period_label"
          | "entry_type"
          | "group_members"
          | "photo_focus_x"
          | "photo_focus_y"
        > & {
          id?: string;
          entry_type?: TeamEntryType;
          group_members?: string[];
          photo_focus_x?: number;
          photo_focus_y?: number;
          display_order?: number;
          period_label?: string;
          created_at?: string;
        };
        Update: Partial<Omit<TeamMember, "id">>;
        Relationships: [];
      };
      announcements: {
        Row: Announcement;
        Insert: Omit<Announcement, "id" | "created_at" | "published_at" | "is_active"> & {
          id?: string;
          published_at?: string;
          is_active?: boolean;
          created_at?: string;
        };
        Update: Partial<Omit<Announcement, "id">>;
        Relationships: [];
      };
      events: {
        Row: Event;
        Insert: Omit<Event, "id" | "created_at" | "synopsis" | "director" | "venue" | "status"> & {
          id?: string;
          synopsis?: string;
          director?: string;
          venue?: string;
          status?: EventStatus;
          created_at?: string;
        };
        Update: Partial<Omit<Event, "id">>;
        Relationships: [
          {
            foreignKeyName: "events_production_id_fkey";
            columns: ["production_id"];
            referencedRelation: "productions";
            referencedColumns: ["id"];
          },
        ];
      };
      event_sessions: {
        Row: EventSession;
        Insert: Omit<EventSession, "id" | "created_at" | "is_active"> & {
          id?: string;
          is_active?: boolean;
          created_at?: string;
        };
        Update: Partial<Omit<EventSession, "id">>;
        Relationships: [
          {
            foreignKeyName: "event_sessions_event_id_fkey";
            columns: ["event_id"];
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_tiers: {
        Row: TicketTier;
        Insert: Omit<
          TicketTier,
          "id" | "created_at" | "reserved_count" | "sold_count" | "partner_count" | "is_open"
        > & {
          id?: string;
          reserved_count?: number;
          sold_count?: number;
          partner_count?: number;
          is_open?: boolean;
          created_at?: string;
        };
        Update: Partial<Omit<TicketTier, "id">>;
        Relationships: [
          {
            foreignKeyName: "ticket_tiers_session_id_fkey";
            columns: ["session_id"];
            referencedRelation: "event_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      bookings: {
        Row: Booking;
        Insert: Omit<
          Booking,
          | "id"
          | "access_token"
          | "created_at"
          | "channel"
          | "institution"
          | "attendee_names"
          | "unique_code"
          | "status"
        > & {
          id?: string;
          access_token?: string;
          channel?: BookingChannel;
          institution?: string;
          attendee_names?: string[];
          unique_code?: number;
          status?: BookingStatus;
          created_at?: string;
        };
        Update: Partial<Omit<Booking, "id">>;
        Relationships: [
          {
            foreignKeyName: "bookings_session_id_fkey";
            columns: ["session_id"];
            referencedRelation: "event_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_tier_id_fkey";
            columns: ["tier_id"];
            referencedRelation: "ticket_tiers";
            referencedColumns: ["id"];
          },
        ];
      };
      partner_allocations: {
        Row: PartnerAllocation;
        Insert: Omit<
          PartnerAllocation,
          "id" | "created_at" | "checked_in_count" | "agreed_amount" | "payment_status"
        > & {
          id?: string;
          checked_in_count?: number;
          agreed_amount?: number;
          payment_status?: PartnerPaymentStatus;
          created_at?: string;
        };
        Update: Partial<Omit<PartnerAllocation, "id">>;
        Relationships: [
          {
            foreignKeyName: "partner_allocations_session_id_fkey";
            columns: ["session_id"];
            referencedRelation: "event_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "partner_allocations_tier_id_fkey";
            columns: ["tier_id"];
            referencedRelation: "ticket_tiers";
            referencedColumns: ["id"];
          },
        ];
      };
      partner_checkin_logs: {
        Row: PartnerCheckinLog;
        Insert: Omit<PartnerCheckinLog, "id" | "checked_in_at"> & {
          id?: string;
          checked_in_at?: string;
        };
        Update: Partial<Omit<PartnerCheckinLog, "id">>;
        Relationships: [
          {
            foreignKeyName: "partner_checkin_logs_partner_allocation_id_fkey";
            columns: ["partner_allocation_id"];
            referencedRelation: "partner_allocations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "partner_checkin_logs_scanned_by_fkey";
            columns: ["scanned_by"];
            referencedRelation: "admin_users";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_coupons: {
        Row: TicketCoupon;
        Insert: Omit<TicketCoupon, "id" | "used_count" | "is_active" | "created_at"> & {
          id?: string;
          used_count?: number;
          is_active?: boolean;
          created_at?: string;
        };
        Update: Partial<Omit<TicketCoupon, "id">>;
        Relationships: [
          {
            foreignKeyName: "ticket_coupons_event_id_fkey";
            columns: ["event_id"];
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      tickets: {
        Row: Ticket;
        Insert: Omit<Ticket, "id" | "created_at" | "holder_institution" | "is_checked_in"> & {
          id?: string;
          holder_institution?: string;
          is_checked_in?: boolean;
          created_at?: string;
        };
        Update: Partial<Omit<Ticket, "id">>;
        Relationships: [
          {
            foreignKeyName: "tickets_session_id_fkey";
            columns: ["session_id"];
            referencedRelation: "event_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_tier_id_fkey";
            columns: ["tier_id"];
            referencedRelation: "ticket_tiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_booking_id_fkey";
            columns: ["booking_id"];
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_scanned_by_fkey";
            columns: ["scanned_by"];
            referencedRelation: "admin_users";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      expire_pending_bookings: {
        Args: Record<string, never>;
        Returns: number;
      };
      create_public_booking: {
        Args: {
          p_session_id: string;
          p_tier_id: string;
          p_quantity: number;
          p_customer_name: string;
          p_customer_phone: string;
          p_customer_email: string;
          p_institution?: string;
          p_attendee_names?: string[];
          p_coupon_code?: string | null;
        };
        Returns: CreatePublicBookingResult;
      };
      approve_booking: {
        Args: {
          p_booking_id: string;
        };
        Returns: ApproveBookingResult;
      };
      reject_or_cancel_booking: {
        Args: {
          p_booking_id: string;
          p_action: "reject" | "cancel";
          p_reason?: string | null;
        };
        Returns: RejectOrCancelBookingResult;
      };
      atomic_checkin_ticket: {
        Args: {
          p_ticket_code: string;
          p_session_id: string;
          p_scanned_by?: string | null;
        };
        Returns: AtomicCheckinTicketResult;
      };
      atomic_checkin_partner: {
        Args: {
          p_partner_code: string;
          p_session_id: string;
          p_quantity_entered?: number;
          p_scanned_by?: string | null;
        };
        Returns: AtomicCheckinPartnerResult;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
