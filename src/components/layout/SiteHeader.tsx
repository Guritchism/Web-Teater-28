"use client";

import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ORGANIZATION_IDENTITY } from "@/data/organization";

export interface SiteHeaderProps {
  hasActiveEvent?: boolean;
}

const DESKTOP_NAV_ITEMS = [
  { href: "/tentang", label: "Tentang" },
  { href: "/program", label: "Program" },
  { href: "/karya", label: "Karya" },
  { href: "/bank-naskah", label: "Bank Naskah" },
  { href: "/tiket", label: "Pesan Tiket", showLiveDot: true },
] as const;

const MOBILE_NAV_ITEMS = [
  { href: "/", label: "Beranda" },
  { href: "/tentang", label: "Tentang" },
  { href: "/program", label: "Program" },
  { href: "/karya", label: "Karya" },
  { href: "/bank-naskah", label: "Bank Naskah" },
  { href: "/tiket", label: "Pesan Tiket", showLiveDot: true },
] as const;

function RouteActiveProvider({
  children,
}: {
  children: (pathname: string) => React.ReactNode;
}) {
  const pathname = usePathname();
  return <>{children(pathname)}</>;
}

function isLinkActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function HeaderContent({
  hasActiveEvent,
  pathname,
}: {
  hasActiveEvent: boolean;
  pathname: string;
}) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!isDrawerOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isDrawerOpen]);

  const closeDrawer = () => setIsDrawerOpen(false);

  return (
    <>
      <header
        className={`fixed top-0 inset-x-0 z-[3000] h-[64px] lg:h-[72px] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isDrawerOpen
            ? "bg-canvas border-b border-border-subtle"
            : isScrolled
              ? "bg-canvas/95 border-b border-border-subtle"
              : "bg-gradient-to-b from-canvas/80 via-canvas/30 to-transparent"
        }`}
      >
        <div className="editorial-container h-full flex items-center justify-between gap-4">
          {/* Kiri: Logo Murni UKM Teater 28 */}
          <Link
            href="/"
            onClick={closeDrawer}
            aria-label="Beranda UKM Teater 28 Universitas Siliwangi"
            className="inline-flex items-center min-h-[44px] shrink-0 group"
          >
            <Image
              src={ORGANIZATION_IDENTITY.logoPath}
              alt="Logo UKM Teater 28"
              width={56}
              height={56}
              priority
              className="size-[42px] lg:size-[48px] object-contain transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
            />
          </Link>

          {/* Tengah (Desktop >= 1024px): 5 Tautan Langsung Minimalis */}
          <nav
            aria-label="Navigasi utama"
            className="hidden lg:flex items-center gap-8"
          >
            {DESKTOP_NAV_ITEMS.map((item) => {
              const active = isLinkActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative inline-flex items-center gap-2 min-h-[44px] py-2 text-[14px] font-medium tracking-[0.01em] transition-colors duration-200 ${
                    active
                      ? "text-text-primary"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  {"showLiveDot" in item && item.showLiveDot && hasActiveEvent ? (
                    <span
                      aria-label="Penjualan tiket aktif"
                      className="inline-block size-1.5 rounded-full bg-accent-gold"
                    />
                  ) : null}
                  <span>{item.label}</span>
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-2 h-px bg-accent-red"
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 lg:gap-4 shrink-0">
            <Link
              href="/cek-tiket"
              onClick={closeDrawer}
              aria-current={isLinkActive(pathname, "/cek-tiket") ? "page" : undefined}
              className={`hidden lg:inline-flex items-center relative min-h-[44px] py-2 text-[14px] font-medium tracking-[0.01em] transition-colors duration-200 ${
                isLinkActive(pathname, "/cek-tiket")
                  ? "text-text-primary"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <span>Cek Tiket</span>
              {isLinkActive(pathname, "/cek-tiket") ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-2 h-px bg-accent-red"
                />
              ) : null}
            </Link>

            <Link
              href="/tiket"
              onClick={closeDrawer}
              className={`lg:hidden inline-flex items-center gap-1.5 min-h-[44px] px-2.5 text-[13px] font-medium tracking-[0.01em] transition-colors duration-200 ${
                isLinkActive(pathname, "/tiket")
                  ? "text-accent-gold"
                  : "text-text-primary hover:text-accent-gold"
              }`}
            >
              {hasActiveEvent ? (
                <span
                  aria-label="Penjualan tiket aktif"
                  className="inline-block size-1.5 rounded-full bg-accent-gold"
                />
              ) : null}
              <span>Pesan Tiket</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsDrawerOpen((prev) => !prev)}
              aria-expanded={isDrawerOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={isDrawerOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
              className="lg:hidden inline-flex min-h-[44px] px-2.5 -mr-2 items-center gap-2 text-[13px] font-medium text-text-primary hover:text-accent-gold transition-colors"
            >
              <span>{isDrawerOpen ? "Tutup" : "Menu"}</span>
              <span className="relative block w-4 h-3" aria-hidden="true">
                <span
                  className={`absolute left-0 top-1/2 block h-[1.5px] w-4 bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isDrawerOpen
                      ? "translate-y-0 rotate-45"
                      : "-translate-y-[3.5px] rotate-0"
                  }`}
                />
                <span
                  className={`absolute left-0 top-1/2 block h-[1.5px] w-4 bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isDrawerOpen
                      ? "translate-y-0 -rotate-45"
                      : "translate-y-[3.5px] rotate-0"
                  }`}
                />
              </span>
            </button>
          </div>
        </div>
      </header>

      <nav
        id="mobile-nav-drawer"
        aria-label="Menu navigasi mobile"
        aria-hidden={!isDrawerOpen}
        data-open={isDrawerOpen}
        className="mobile-nav-sheet lg:hidden fixed inset-0 z-[2999] bg-canvas flex flex-col justify-between pt-20 pb-[max(2rem,env(safe-area-inset-bottom))] overflow-y-auto"
      >
        <div className="editorial-container flex-1 flex flex-col justify-center">
          <ul className="divide-y divide-border-subtle/70 border-y border-border-subtle/70">
            {MOBILE_NAV_ITEMS.map((item, idx) => {
              const active = isLinkActive(pathname, item.href);
              return (
                <li
                  key={item.href}
                  style={{
                    transitionDelay: isDrawerOpen ? `${idx * 35 + 40}ms` : "0ms",
                  }}
                  className={`transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isDrawerOpen
                      ? "opacity-100 translate-y-0"
                      : "opacity-0 translate-y-2"
                  }`}
                >
                  <Link
                    href={item.href}
                    onClick={closeDrawer}
                    tabIndex={isDrawerOpen ? 0 : -1}
                    className={`flex items-center justify-between py-4 min-h-[56px] font-display text-[28px] leading-[1.1] tracking-[-0.015em] transition-colors duration-200 ${
                      active
                        ? "text-accent-gold"
                        : "text-text-primary hover:text-accent-red"
                    }`}
                  >
                    <span>{item.label}</span>
                    {"showLiveDot" in item && item.showLiveDot && hasActiveEvent ? (
                      <span className="badge-gold">Dibuka</span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="editorial-container pt-8 flex flex-wrap items-center justify-between gap-4 text-xs uppercase tracking-[0.14em]">
          <Link
            href="/cek-tiket"
            onClick={closeDrawer}
            tabIndex={isDrawerOpen ? 0 : -1}
            className="min-h-[44px] inline-flex items-center text-text-primary hover:text-accent-red"
          >
            Cek Tiket
          </Link>
          <a
            href={ORGANIZATION_IDENTITY.humasWhatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            tabIndex={isDrawerOpen ? 0 : -1}
            className="min-h-[44px] inline-flex items-center text-text-secondary hover:text-text-primary"
          >
            WhatsApp Humas
          </a>
          <Link
            href="/admin"
            onClick={closeDrawer}
            tabIndex={isDrawerOpen ? 0 : -1}
            className="min-h-[44px] inline-flex items-center text-text-muted hover:text-text-primary"
          >
            Admin
          </Link>
        </div>
      </nav>
    </>
  );
}

export function SiteHeader({ hasActiveEvent = false }: SiteHeaderProps) {
  return (
    <Suspense fallback={<HeaderContent hasActiveEvent={hasActiveEvent} pathname="" />}>
      <RouteActiveProvider>
        {(pathname) => (
          <HeaderContent hasActiveEvent={hasActiveEvent} pathname={pathname} />
        )}
      </RouteActiveProvider>
    </Suspense>
  );
}
