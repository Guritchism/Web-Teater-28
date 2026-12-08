import Image from "next/image";
import Link from "next/link";
import { ORGANIZATION_IDENTITY } from "@/data/organization";

const FOOTER_LINKS = [
  { href: "/tentang", label: "Tentang" },
  { href: "/program", label: "Program" },
  { href: "/karya", label: "Karya" },
  { href: "/bank-naskah", label: "Bank Naskah" },
  { href: "/tiket", label: "Pesan Tiket" },
  { href: "/cek-tiket", label: "Cek Tiket" },
] as const;

export function SiteFooter() {
  return (
    <footer
      id="site-footer"
      className="bg-canvas text-text-primary border-t border-border-subtle"
    >
      {/* Lapis Atas: Identitas + Navigasi Ringkas 1 Baris */}
      <div className="editorial-container py-12 lg:py-16 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
        <div className="flex items-center gap-3.5">
          <Link
            href="/"
            aria-label="Beranda UKM Teater 28"
            className="shrink-0"
          >
            <Image
              src={ORGANIZATION_IDENTITY.logoPath}
              alt="Logo UKM Teater 28 Universitas Siliwangi"
              width={40}
              height={40}
              className="size-10 object-contain"
            />
          </Link>
          <div className="space-y-0.5">
            <p className="font-display font-medium text-lg leading-tight text-text-primary">
              {ORGANIZATION_IDENTITY.name}
            </p>
            <p className="text-xs text-text-secondary">
              Sejak 1990 ·{" "}
              <span className="italic text-text-muted">
                {ORGANIZATION_IDENTITY.motto}.
              </span>
            </p>
          </div>
        </div>

        <nav
          aria-label="Navigasi footer"
          className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-x-7 gap-y-1 text-[14px] font-medium text-text-secondary"
        >
          {FOOTER_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="min-h-[44px] inline-flex items-center hover:text-text-primary transition-colors duration-200"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="border-t border-border-subtle/70 bg-surface-alt">
        <div className="editorial-container py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] grid grid-cols-1 lg:grid-cols-12 gap-y-4 lg:gap-x-6 items-center text-xs text-text-secondary">
          <p className="lg:col-span-5 leading-[1.6] text-text-secondary">
            {ORGANIZATION_IDENTITY.secretariat}
          </p>

          <div className="lg:col-span-4 flex flex-wrap items-center gap-x-5 gap-y-1">
            <a
              href={`mailto:${ORGANIZATION_IDENTITY.email}`}
              className="min-h-[44px] inline-flex items-center text-text-primary hover:text-accent-red-text transition-colors duration-200"
            >
              {ORGANIZATION_IDENTITY.email}
            </a>
            <a
              href={ORGANIZATION_IDENTITY.humasWhatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="numeric-tabular min-h-[44px] inline-flex items-center text-text-primary hover:text-accent-red-text transition-colors duration-200"
            >
              WA {ORGANIZATION_IDENTITY.humasPhone}
            </a>
          </div>

          <div className="lg:col-span-3 flex flex-wrap items-center lg:justify-end gap-x-4 gap-y-1">
            <a
              href={ORGANIZATION_IDENTITY.socialLinks.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center hover:text-text-primary transition-colors duration-200"
            >
              Instagram
            </a>
            <a
              href={ORGANIZATION_IDENTITY.socialLinks.youtube}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center hover:text-text-primary transition-colors duration-200"
            >
              YouTube
            </a>
            <a
              href={ORGANIZATION_IDENTITY.socialLinks.tiktok}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center hover:text-text-primary transition-colors duration-200"
            >
              TikTok
            </a>
            <span aria-hidden="true" className="text-border-subtle">
              |
            </span>
            <Link
              href="/admin"
              className="min-h-[44px] inline-flex items-center text-text-muted hover:text-text-primary transition-colors duration-200"
            >
              Admin
            </Link>
          </div>
        </div>

        <div className="editorial-container pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 border-t border-border-subtle/40">
          <p className="text-[11px] text-text-muted/55">
            Dibuat oleh : Adidan Genteng (didan.grtch)
          </p>
        </div>
      </div>
    </footer>
  );
}
