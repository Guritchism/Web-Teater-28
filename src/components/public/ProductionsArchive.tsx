"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Production, ProgramCategory } from "@/types/database";
import { ORGANIZATION_IDENTITY } from "@/data/organization";

interface ProductionsArchiveProps {
  productions: Production[];
}

type CategoryFilter = "all" | ProgramCategory;
type ArchiveViewMode = "grid" | "list";

const CATEGORY_LABELS: Record<ProgramCategory, string> = {
  "pentas-keliling": "Pentas Keliling",
  resital: "Resital",
  sme: "SME",
  bst: "BST",
  lainnya: "Lainnya",
};

const FILTER_TABS: Array<{ key: CategoryFilter; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "pentas-keliling", label: "Pentas Keliling" },
  { key: "resital", label: "Resital" },
  { key: "sme", label: "SME" },
  { key: "bst", label: "BST" },
  { key: "lainnya", label: "Lainnya" },
];

export function ProductionsArchive({ productions }: ProductionsArchiveProps) {
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>("all");
  const [viewMode, setViewMode] = useState<ArchiveViewMode>("grid");

  const availableCategories = new Set(
    productions.map((item) => item.program_category)
  );
  const visibleTabs = FILTER_TABS.filter(
    (tab) => tab.key === "all" || availableCategories.has(tab.key)
  );

  const filtered =
    selectedCategory === "all"
      ? productions
      : productions.filter((item) => item.program_category === selectedCategory);

  return (
    <div className="space-y-8 lg:space-y-10">
      {/* Bar Filter Scroll Horizontal Mobile + Toggle Tampilan Desktop */}
      <div className="flex items-end justify-between gap-4 border-b border-border-subtle">
        <div
          role="tablist"
          aria-label="Filter kategori pementasan"
          className="flex flex-nowrap items-center gap-x-6 overflow-x-auto no-scrollbar -mx-5 px-5 sm:mx-0 sm:px-0"
        >
          {visibleTabs.map((tab) => {
            const isActive = selectedCategory === tab.key;
            const count =
              tab.key === "all"
                ? productions.length
                : productions.filter((item) => item.program_category === tab.key)
                    .length;

            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedCategory(tab.key)}
                className={`shrink-0 whitespace-nowrap min-h-[44px] pb-3 text-sm font-medium border-b-2 transition-colors duration-200 -mb-[1px] ${
                  isActive
                    ? "border-accent-red text-text-primary"
                    : "border-transparent text-text-secondary hover:text-text-primary"
                }`}
              >
                <span>{tab.label}</span>
                <span className="numeric-tabular ml-1.5 text-[11px] text-text-muted">
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {productions.length > 0 ? (
          <div
            role="group"
            aria-label="Mode tampilan arsip"
            className="hidden sm:flex items-center gap-1 pb-2 shrink-0"
          >
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-pressed={viewMode === "grid"}
              className={`min-h-[44px] px-3.5 border text-xs font-medium transition-colors duration-200 ${
                viewMode === "grid"
                  ? "border-border-strong bg-elevated text-text-primary"
                  : "border-border-control bg-transparent text-text-secondary hover:text-text-primary"
              }`}
            >
              Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-pressed={viewMode === "list"}
              className={`min-h-[44px] px-3.5 border text-xs font-medium transition-colors duration-200 ${
                viewMode === "list"
                  ? "border-border-strong bg-elevated text-text-primary"
                  : "border-border-control bg-transparent text-text-secondary hover:text-text-primary"
              }`}
            >
              Daftar
            </button>
          </div>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <div className="border-t border-border-subtle pt-6 max-w-lg space-y-2">
          <p className="font-display text-2xl text-text-primary">
            Arsip dokumentasi belum tersedia
          </p>
          <p className="text-sm text-text-secondary leading-[1.65]">
            Data pementasan untuk kategori ini belum tersedia.
          </p>
        </div>
      ) : viewMode === "grid" ? (
        <>
          {/* Mobile (< 640px): Baris Media Ringkas dengan Poster Utama Potret */}
          <ul className="sm:hidden divide-y divide-border-subtle border-y border-border-subtle">
            {filtered.map((item) => {
              const coverSrc =
                item.poster_url ||
                item.documentation_images[0] ||
                ORGANIZATION_IDENTITY.heroImagePath;

              return (
                <li key={item.id}>
                  <Link
                    href={`/karya/${item.slug}`}
                    className="py-4 flex items-center gap-4 group"
                  >
                    <div className="relative w-16 aspect-[3/4] shrink-0 bg-canvas overflow-hidden border border-border-subtle">
                      <Image
                        src={coverSrc}
                        alt={`Poster utama ${item.title}`}
                        fill
                        sizes="64px"
                        className="object-cover object-top"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="numeric-tabular text-[11px] uppercase tracking-[0.1em] text-accent-gold">
                        {item.year} · {CATEGORY_LABELS[item.program_category]}
                      </p>
                      <h3 className="font-display font-medium text-lg leading-[1.2] text-text-primary group-hover:text-accent-red-text transition-colors duration-200 line-clamp-2">
                        {item.title}
                      </h3>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* Tablet/Desktop (>= 640px): Grid Poster Utama 2 -> 3 Kolom */}
          <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-12">
            {filtered.map((item) => {
              const coverSrc =
                item.poster_url ||
                item.documentation_images[0] ||
                ORGANIZATION_IDENTITY.heroImagePath;

              return (
                <article key={item.id} className="group">
                  <Link href={`/karya/${item.slug}`} className="block space-y-3.5">
                    <div className="relative w-full aspect-[4/5] bg-canvas overflow-hidden border border-border-subtle">
                      <Image
                        src={coverSrc}
                        alt={`Poster utama pementasan ${item.title}`}
                        fill
                        sizes="(max-width: 1024px) 46vw, 28vw"
                        className="object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3 text-[11px] uppercase tracking-[0.12em]">
                        <span className="text-text-secondary">
                          {CATEGORY_LABELS[item.program_category]}
                        </span>
                        <span className="numeric-tabular font-medium text-accent-gold">
                          {item.year}
                        </span>
                      </div>

                      <h3 className="font-display font-medium text-2xl leading-[1.15] text-text-primary group-hover:text-accent-red-text transition-colors duration-200 line-clamp-2">
                        {item.title}
                      </h3>

                      {item.synopsis ? (
                        <p className="text-sm text-text-secondary leading-[1.6] line-clamp-2">
                          {item.synopsis}
                        </p>
                      ) : null}
                    </div>
                  </Link>
                </article>
              );
            })}
          </div>
        </>
      ) : (
        <ul className="divide-y divide-border-subtle border-y border-border-subtle">
          {filtered.map((item) => (
            <li key={item.id}>
              <Link
                href={`/karya/${item.slug}`}
                className="group py-5 px-2 -mx-2 grid grid-cols-1 lg:grid-cols-12 gap-y-1.5 lg:gap-x-5 items-baseline hover:bg-elevated transition-colors duration-200"
              >
                <div className="lg:col-span-2">
                  <span className="numeric-tabular text-xs font-medium text-accent-gold">
                    {item.year}
                  </span>
                </div>
                <div className="lg:col-span-5">
                  <h3 className="font-display font-medium text-xl lg:text-2xl leading-[1.18] text-text-primary group-hover:text-accent-red-text transition-colors duration-200">
                    {item.title}
                  </h3>
                </div>
                <div className="lg:col-span-3 text-xs text-text-secondary">
                  {CATEGORY_LABELS[item.program_category]}
                </div>
                <div className="lg:col-span-2 lg:text-right">
                  <span className="text-xs font-medium text-text-secondary group-hover:text-accent-red-text">
                    Buka detail
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
