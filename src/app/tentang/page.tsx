import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  ORGANIZATION_HISTORY,
  ORGANIZATION_INTRO,
  VISION_MISSION,
} from "@/data/organization";
import { getAppSettings, getTeamMembers } from "@/lib/queries/public";
import { PublicShell } from "@/components/layout/PublicShell";
import { TeamDirectoryTabs } from "@/components/public/TeamDirectoryTabs";

export const metadata: Metadata = {
  title: "Tentang & Kepengurusan",
  description:
    "Profil UKM Teater 28 Universitas Siliwangi, sejarah pendirian 28 Oktober 1990, Visi & Misi, serta direktori kepengurusan periode 2025/2026.",
};

const SECTION_JUMP_LINKS = [
  { href: "#profil", label: "Profil" },
  { href: "#sejarah", label: "Sejarah 1990" },
  { href: "#visi-misi", label: "Visi & Misi" },
  { href: "#kepengurusan", label: "Kepengurusan" },
] as const;

async function VisionMissionContent() {
  await connection();
  const settings = await getAppSettings();
  const visionText = settings.vision_text || VISION_MISSION.vision;
  const missions =
    settings.mission_items.length > 0
      ? settings.mission_items
      : [...VISION_MISSION.missions];

  return (
    <div className="editorial-container grid grid-cols-1 lg:grid-cols-12 gap-y-8 lg:gap-x-10 items-start">
      <div className="lg:col-span-4 space-y-2">
        <h2 className="font-display font-medium text-[30px] sm:text-[38px] lg:text-[44px] leading-[1.08] tracking-[-0.02em] text-text-primary">
          Visi &amp; Misi
        </h2>
        <p className="numeric-tabular text-xs font-medium uppercase tracking-[0.14em] text-accent-gold">
          Periode {settings.organization_period}
        </p>
      </div>

      <div className="lg:col-span-8 space-y-10">
        <div className="space-y-2.5">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-accent-gold">
            Visi
          </p>
          <p className="font-display italic text-[22px] sm:text-[26px] lg:text-[30px] leading-[1.35] text-text-primary">
            “{visionText}”
          </p>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-accent-gold">
            Misi
          </p>
          <ol className="divide-y divide-border-subtle border-y border-border-subtle">
            {missions.map((mission, idx) => (
              <li
                key={idx}
                className="py-4 flex items-baseline gap-4 text-[15px] sm:text-base text-text-primary/90 leading-[1.65]"
              >
                <span className="numeric-tabular text-xs font-medium text-accent-gold shrink-0">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <span>{mission}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

async function TeamDirectoryContent() {
  await connection();
  const settings = await getAppSettings();
  const period = settings.organization_period || "2025/2026";
  let members = await getTeamMembers(period);
  if (members.length === 0) {
    members = await getTeamMembers();
  }
  return (
    <div className="editorial-container space-y-8 lg:space-y-12">
      <div className="space-y-2.5 max-w-2xl">
        <h2 className="font-display font-medium text-[30px] sm:text-[38px] lg:text-[44px] leading-[1.08] tracking-[-0.02em] text-text-primary">
          Kepengurusan {period}
        </h2>
        <p className="text-sm sm:text-[15px] text-text-secondary leading-[1.65]">
          Steering Committee dan empat dimensi kekaryaan UKM Teater 28
          Universitas Siliwangi. Pilih dimensi di bawah untuk menyaring anggota.
        </p>
      </div>

      <TeamDirectoryTabs members={members} />
    </div>
  );
}

export default function TentangPage() {
  return (
    <PublicShell>
      {/* 1. PROFIL ORGANISASI */}
      <section
        id="profil"
        className="scroll-mt-20 bg-canvas pt-24 pb-14 sm:pt-28 sm:pb-16 lg:pt-36 lg:pb-24"
      >
        <div className="editorial-container space-y-8 lg:space-y-12">
          <div className="space-y-4 max-w-3xl">
            <h1 className="font-display font-medium text-[38px] sm:text-[52px] lg:text-[66px] leading-[1.02] tracking-[-0.025em] text-text-primary text-balance">
              {ORGANIZATION_INTRO.headline}
            </h1>
            <div className="space-y-4 text-[15px] sm:text-base lg:text-[17px] leading-[1.7] text-text-secondary max-w-[64ch]">
              {ORGANIZATION_INTRO.paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          </div>

          <nav
            aria-label="Navigasi bagian halaman Tentang"
            className="flex flex-nowrap items-center gap-x-6 overflow-x-auto no-scrollbar border-y border-border-subtle py-1 -mx-5 px-5 sm:mx-0 sm:px-0"
          >
            {SECTION_JUMP_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="shrink-0 whitespace-nowrap inline-flex items-center min-h-[44px] text-xs font-medium uppercase tracking-[0.14em] text-text-secondary hover:text-text-primary transition-colors duration-200"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </section>

      {/* 2. SEJARAH PENDIRIAN 1990 */}
      <section
        id="sejarah"
        className="scroll-mt-20 bg-surface-alt py-16 sm:py-20 lg:py-28 border-t border-border-subtle"
      >
        <div className="editorial-container space-y-12 lg:space-y-16">
          <div className="space-y-3 max-w-2xl">
            <h2 className="text-balance font-display font-medium text-[30px] sm:text-[38px] lg:text-[44px] leading-[1.08] tracking-[-0.02em] text-text-primary">
              {ORGANIZATION_HISTORY.heading}
            </h2>
            <p className="text-[15px] sm:text-base leading-[1.68] text-text-secondary">
              {ORGANIZATION_HISTORY.lead}
            </p>
          </div>

          <div className="divide-y divide-border-subtle border-y border-border-subtle">
            {ORGANIZATION_HISTORY.milestones.map((milestone) => (
              <article
                key={milestone.year}
                className="py-6 lg:py-8 grid grid-cols-1 lg:grid-cols-12 gap-y-2 lg:gap-x-6 items-baseline"
              >
                <div className="lg:col-span-3">
                  <span className="numeric-tabular text-xs font-medium uppercase tracking-[0.14em] text-accent-gold">
                    {milestone.year}
                  </span>
                </div>
                <div className="lg:col-span-9 space-y-2 max-w-2xl">
                  <h3 className="font-display font-medium text-xl sm:text-2xl leading-[1.2] text-text-primary">
                    {milestone.title}
                  </h3>
                  <p className="text-sm sm:text-[15px] text-text-secondary leading-[1.68]">
                    {milestone.description}
                  </p>
                </div>
              </article>
            ))}
          </div>

          <div className="space-y-6 pt-2">
            <h3 className="font-display font-medium text-2xl lg:text-[30px] leading-[1.15] text-text-primary">
              Perintis, Pendiri &amp; Budayawan Pengawal
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
              {ORGANIZATION_HISTORY.foundersAndCulturalFigures.map((figure) => (
                <div
                  key={figure.name}
                  className="border-t border-border-subtle pt-4 space-y-1.5"
                >
                  <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-accent-gold">
                    {figure.role}
                  </p>
                  <p className="font-display font-medium text-lg sm:text-xl leading-[1.25] text-text-primary">
                    {figure.name}
                  </p>
                  <p className="text-sm text-text-secondary leading-[1.6]">
                    {figure.note}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. VISI & MISI (Dinamis dari Panel Admin) */}
      <section
        id="visi-misi"
        className="scroll-mt-20 bg-canvas py-16 sm:py-20 lg:py-28 border-t border-border-subtle"
      >
        <Suspense
          fallback={
            <div className="editorial-container grid grid-cols-1 lg:grid-cols-12 gap-y-8 lg:gap-x-10 items-start">
              <div className="lg:col-span-4">
                <h2 className="font-display font-medium text-[30px] sm:text-[38px] lg:text-[44px] leading-[1.08] tracking-[-0.02em] text-text-primary">
                  Visi &amp; Misi
                </h2>
              </div>
              <div className="lg:col-span-8 space-y-10">
                <p className="font-display italic text-[22px] sm:text-[26px] lg:text-[30px] leading-[1.35] text-text-primary">
                  “{VISION_MISSION.vision}”
                </p>
              </div>
            </div>
          }
        >
          <VisionMissionContent />
        </Suspense>
      </section>

      {/* 4. KEPENGURUSAN AKTIF (Filterable Mobile-First Tabs) */}
      <section
        id="kepengurusan"
        className="scroll-mt-20 bg-surface-alt py-16 sm:py-20 lg:py-28 border-t border-border-subtle"
      >
        <Suspense
          fallback={
            <div className="editorial-container py-8 text-sm text-text-secondary">
              Memuat direktori kepengurusan...
            </div>
          }
        >
          <TeamDirectoryContent />
        </Suspense>
      </section>
    </PublicShell>
  );
}
