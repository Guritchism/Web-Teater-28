"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ORGANIZATION_IDENTITY } from "@/data/organization";
import type { AuthenticatedStaff } from "@/lib/auth/admin-guard";

interface AdminShellProps {
  staff: AuthenticatedStaff;
  title: string;
  subtitle?: string;
  pendingReviewCount?: number;
  children: ReactNode;
}

interface AdminNavItem {
  href: string;
  label: string;
  hint: string;
  roles: Array<"admin" | "gate_officer">;
  badgeKey?: "pending_review";
}

interface AdminNavGroup {
  heading: string;
  items: readonly AdminNavItem[];
}

const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  {
    heading: "Operasional Tiket",
    items: [
      {
        href: "/admin",
        label: "Ringkasan",
        hint: "Pantau penjualan & tugas hari ini",
        roles: ["admin"],
      },
      {
        href: "/admin/orders",
        label: "Verifikasi & Kasir",
        hint: "Cek bukti transfer & jual tunai",
        roles: ["admin"],
        badgeKey: "pending_review",
      },
      {
        href: "/admin/scanner",
        label: "Scan Tiket Masuk",
        hint: "Pindai QR penonton di pintu",
        roles: ["admin", "gate_officer"],
      },
    ],
  },
  {
    heading: "Acara & Harga",
    items: [
      {
        href: "/admin/events",
        label: "Acara & Jadwal",
        hint: "Atur pementasan, sesi & harga umum",
        roles: ["admin"],
      },
      {
        href: "/admin/coupons",
        label: "Kupon Diskon",
        hint: "Kode tarif pelajar & potongan khusus",
        roles: ["admin"],
      },
      {
        href: "/admin/partners",
        label: "Rombongan Sekolah",
        hint: "Tiket kolektif mitra & Master QR",
        roles: ["admin"],
      },
      {
        href: "/admin/invitations",
        label: "Tamu Undangan",
        hint: "Tiket gratis tamu kehormatan",
        roles: ["admin"],
      },
    ],
  },
  {
    heading: "Website & Laporan",
    items: [
      {
        href: "/admin/export",
        label: "Laporan Excel",
        hint: "Unduh rekap tiket & keuangan",
        roles: ["admin"],
      },
      {
        href: "/admin/content",
        label: "Konten Website",
        hint: "Karya, pengurus & sinkronisasi",
        roles: ["admin"],
      },
      {
        href: "/admin/settings",
        label: "Rekening & Petugas",
        hint: "No. rekening, QRIS & akun panitia",
        roles: ["admin"],
      },
    ],
  },
];

function AdminNavLinkInner({
  href,
  label,
  badgeCount,
  onNavigate,
}: {
  href: string;
  label: string;
  badgeCount?: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const isActive =
    href === "/admin"
      ? pathname === "/admin"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      className={`flex items-center justify-between gap-2 px-4 py-2.5 text-sm border-l-2 transition-colors ${
        isActive
          ? "bg-elevated border-l-accent-red text-text-primary font-medium"
          : "border-l-transparent text-text-secondary hover:bg-elevated/60 hover:text-text-primary"
      }`}
    >
      <span className="truncate">{label}</span>
      {badgeCount && badgeCount > 0 ? (
        <span className="numeric-tabular px-2 py-0.5 text-[11px] font-medium bg-accent-gold text-canvas shrink-0">
          {badgeCount}
        </span>
      ) : null}
    </Link>
  );
}

function AdminNavLink({
  href,
  label,
  badgeCount,
  onNavigate,
}: {
  href: string;
  label: string;
  badgeCount?: number;
  onNavigate?: () => void;
}) {
  return (
    <Suspense
      fallback={
        <Link
          href={href}
          className="flex items-center px-4 py-2.5 text-sm border-l-2 border-l-transparent text-text-secondary"
        >
          {label}
        </Link>
      }
    >
      <AdminNavLinkInner
        href={href}
        label={label}
        badgeCount={badgeCount}
        onNavigate={onNavigate}
      />
    </Suspense>
  );
}

export function AdminShell({
  staff,
  title,
  subtitle,
  pendingReviewCount,
  children,
}: AdminShellProps) {
  const router = useRouter();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const visibleGroups = ADMIN_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.roles.includes(staff.role)),
  })).filter((group) => group.items.length > 0);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isMobileMenuOpen]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await fetch("/api/admin/auth/logout", { method: "POST" });
    } finally {
      router.push("/admin/login");
      router.refresh();
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-text-primary flex flex-col lg:flex-row">
      <a href="#admin-main-content" className="skip-link">
        Lewati ke konten admin
      </a>
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between bg-surface-alt border-r border-border-subtle">
        <div className="space-y-6 pb-6">
          <div className="h-[72px] px-5 flex items-center justify-between border-b border-border-subtle">
            <Link href={staff.role === "admin" ? "/admin" : "/admin/scanner"}>
              <Image
                src={ORGANIZATION_IDENTITY.logoPath}
                alt="Logo UKM Teater 28"
                width={96}
                height={32}
                className="h-7 w-auto object-contain"
              />
            </Link>
            <span className="text-[11px] uppercase tracking-[0.1em] text-accent-gold">
              {staff.role === "admin" ? "Panel Admin" : "Petugas Pintu"}
            </span>
          </div>

          <nav aria-label="Menu Panel Admin" className="space-y-6">
            {visibleGroups.map((group) => (
              <div key={group.heading} className="space-y-1">
                <p className="px-4 text-[10px] font-medium uppercase tracking-[0.14em] text-text-muted">
                  {group.heading}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => (
                    <AdminNavLink
                      key={item.href}
                      href={item.href}
                      label={item.label}
                      badgeCount={
                        item.badgeKey === "pending_review"
                          ? pendingReviewCount
                          : undefined
                      }
                    />
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="p-5 border-t border-border-subtle space-y-4">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-text-primary truncate">
              {staff.full_name}
            </p>
            <p className="text-xs text-text-muted truncate">{staff.email}</p>
          </div>

          <div className="flex flex-col gap-2">
            <Link
              href="/"
              target="_blank"
              className="text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-accent-red py-1"
            >
              Lihat Web Publik ↗
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="min-h-[44px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-accent-red hover:border-accent-red text-left"
            >
              {isLoggingOut ? "Keluar..." : "Keluar"}
            </button>
          </div>
        </div>
      </aside>

      {/* Topbar Mobile */}
      <header className="lg:hidden h-16 px-4 bg-surface-alt border-b border-border-subtle flex items-center justify-between gap-4 sticky top-0 z-30">
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(true)}
          className="min-h-[44px] px-3 border border-border-subtle text-xs uppercase tracking-[0.1em] text-text-primary hover:border-accent-red"
        >
          Menu
          {pendingReviewCount && pendingReviewCount > 0 ? (
            <span className="numeric-tabular ml-2 px-1.5 py-0.5 bg-accent-gold text-canvas text-[10px] font-medium">
              {pendingReviewCount}
            </span>
          ) : null}
        </button>

        <Link href={staff.role === "admin" ? "/admin" : "/admin/scanner"}>
          <Image
            src={ORGANIZATION_IDENTITY.logoPath}
            alt="Logo UKM Teater 28"
            width={88}
            height={28}
            className="h-7 w-auto object-contain"
          />
        </Link>

        <span className="text-[11px] uppercase tracking-[0.08em] text-accent-gold">
          {staff.role === "admin" ? "Admin" : "Pintu"}
        </span>
      </header>

      {/* Drawer Mobile */}
      {isMobileMenuOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigasi Panel Admin"
          className="fixed inset-0 z-50 bg-surface-alt flex flex-col justify-between p-5 lg:hidden"
        >
          <div className="flex items-center justify-between border-b border-border-subtle pb-4">
            <span className="text-xs uppercase tracking-[0.08em] text-accent-gold">
              {staff.role === "admin" ? "Menu Panel Admin" : "Menu Petugas Pintu"}
            </span>
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(false)}
              className="min-h-[44px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-accent-red"
            >
              Tutup
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto py-5 space-y-6 border-b border-border-subtle">
            {visibleGroups.map((group) => (
              <div key={group.heading} className="space-y-1.5">
                <p className="px-4 text-[10px] font-medium uppercase tracking-[0.14em] text-text-muted">
                  {group.heading}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => (
                    <AdminNavLink
                      key={item.href}
                      href={item.href}
                      label={item.label}
                      badgeCount={
                        item.badgeKey === "pending_review"
                          ? pendingReviewCount
                          : undefined
                      }
                      onNavigate={() => setIsMobileMenuOpen(false)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </nav>

          <div className="pt-4 space-y-3">
            <div>
              <p className="text-sm font-medium text-text-primary">{staff.full_name}</p>
              <p className="text-xs text-text-muted">{staff.email}</p>
            </div>
            <div className="flex items-center justify-between gap-4">
              <Link
                href="/"
                target="_blank"
                className="text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-accent-red"
              >
                Web Publik ↗
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="min-h-[44px] px-4 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-primary hover:text-accent-red hover:border-accent-red"
              >
                {isLoggingOut ? "Keluar..." : "Keluar"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <main id="admin-main-content" tabIndex={-1} className="flex-1 min-w-0 focus:outline-none">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-8">
          <div className="border-b border-border-subtle pb-6 space-y-1.5">
            <h1 className="font-display font-medium text-3xl md:text-[40px] leading-[1.15] text-text-primary">
              {title}
            </h1>
            {subtitle ? (
              <p className="text-sm text-text-secondary max-w-2xl leading-[1.6]">
                {subtitle}
              </p>
            ) : null}
          </div>

          {children}
        </div>
      </main>
    </div>
  );
}
