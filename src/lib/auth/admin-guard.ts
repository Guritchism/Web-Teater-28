/**
 * Lapisan Autentikasi & Otorisasi RBAC Panel Admin (Server-Only).
 * Memverifikasi user melalui `supabase.auth.getUser()` (bukan `getSession()`),
 * lalu mencocokkan peran di tabel `admin_users` (`admin` | `gate_officer`).
 */
import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AdminRole } from "@/types/database";

export interface AuthenticatedStaff {
  id: string;
  email: string;
  full_name: string;
  role: AdminRole;
}

export async function getCurrentStaff(): Promise<AuthenticatedStaff | null> {
  try {
    const supabase = await createServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return null;
    }

    const admin = createAdminClient();
    const { data: staff, error: staffError } = await admin
      .from("admin_users")
      .select("id, email, full_name, role")
      .eq("id", user.id)
      .maybeSingle();

    if (staffError || !staff) {
      return null;
    }

    return staff;
  } catch {
    return null;
  }
}

/**
 * Guard untuk Server Components yang khusus diakses peran `admin`.
 * - Belum login -> redirect `/admin/login`
 * - Peran `gate_officer` -> redirect `/admin/scanner`
 */
export async function requireAdmin(): Promise<AuthenticatedStaff> {
  const staff = await getCurrentStaff();
  if (!staff) {
    redirect("/admin/login");
  }
  if (staff.role !== "admin") {
    redirect("/admin/scanner");
  }
  return staff;
}

/**
 * Guard untuk Server Components yang dapat diakses `admin` maupun `gate_officer`.
 */
export async function requireGateStaff(): Promise<AuthenticatedStaff> {
  const staff = await getCurrentStaff();
  if (!staff) {
    redirect("/admin/login");
  }
  return staff;
}

type ApiGuardResult =
  | { ok: true; staff: AuthenticatedStaff }
  | { ok: false; response: NextResponse };

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

/**
 * Guard untuk Route Handlers `/api/admin/*` non-scanner (khusus `admin`).
 * Mengembalikan `401` bila belum login dan `403` bila peran bukan `admin`.
 */
export async function requireAdminApi(): Promise<ApiGuardResult> {
  const staff = await getCurrentStaff();
  if (!staff) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Sesi tidak valid. Silakan login kembali." },
        { status: 401, headers: NO_STORE_HEADERS }
      ),
    };
  }

  if (staff.role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Akses ditolak. Fitur ini khusus peran admin." },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  return { ok: true, staff };
}

/**
 * Guard untuk Route Handlers yang dapat diakses `admin` maupun `gate_officer`.
 */
export async function requireGateStaffApi(): Promise<ApiGuardResult> {
  const staff = await getCurrentStaff();
  if (!staff) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Sesi tidak valid. Silakan login kembali." },
        { status: 401, headers: NO_STORE_HEADERS }
      ),
    };
  }

  return { ok: true, staff };
}
