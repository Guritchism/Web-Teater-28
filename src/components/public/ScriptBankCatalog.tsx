"use client";

import { useEffect, useState } from "react";
import {
  SCRIPT_CATEGORIES,
  type ScriptBankResult,
  type ScriptCategoryKey,
  type ScriptFileItem,
} from "@/lib/services/google-drive";

interface ScriptBankCatalogProps {
  result: ScriptBankResult;
}

type CategoryFilter = "all" | ScriptCategoryKey;

function formatFileSize(bytes: number | null): string | null {
  if (bytes === null || Number.isNaN(bytes) || bytes <= 0) return null;
  if (bytes < 1024 * 1024) {
    const kb = Math.max(1, Math.round(bytes / 1024));
    return `${kb} KB`;
  }
  const mb = (bytes / (1024 * 1024)).toFixed(1).replace(".", ",");
  return `${mb} MB`;
}

function formatModifiedDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function ScriptBankCatalog({ result }: ScriptBankCatalogProps) {
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeScript, setActiveScript] = useState<ScriptFileItem | null>(null);

  // Mendukung tautan langsung dari Menu Overlay (mis. /bank-naskah?kategori=monolog)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const param = params.get("kategori")?.trim().toLowerCase();
    if (!param) return;

    const matched = SCRIPT_CATEGORIES.find(
      (cat) =>
        cat.key.toLowerCase() === param ||
        cat.key.toLowerCase().includes(param) ||
        cat.label.toLowerCase().includes(param)
    );
    if (matched) {
      const timer = window.setTimeout(() => setSelectedCategory(matched.key), 0);
      return () => window.clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    if (!activeScript) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveScript(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeScript]);

  if (result.status !== "ok") {
    return (
      <div className="space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-6 lg:gap-x-5 items-start">
          <div className="lg:col-span-4 space-y-2">
            <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-accent-gold">
              Sinkronisasi Google Drive
            </p>
            <p className="text-sm text-text-secondary">
              Pustaka PDF bebas akses tanpa login.
            </p>
          </div>
          <div className="lg:col-span-8 border border-border-subtle bg-elevated p-6 md:p-8 space-y-3">
            <h2 className="font-display font-medium text-2xl md:text-3xl text-text-primary">
              Katalog naskah belum dapat dimuat
            </h2>
            <p className="text-sm md:text-[15px] text-text-secondary max-w-2xl leading-[1.68]">
              {result.message ??
                "Daftar naskah PDF dari Google Drive belum tersedia saat ini."}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 border-t border-border-subtle pt-8">
          {SCRIPT_CATEGORIES.map((category, idx) => (
            <div key={category.key} className="space-y-1.5">
              <p className="numeric-tabular text-xs font-medium text-accent-gold">
                {String(idx + 1).padStart(2, "0")}
              </p>
              <p className="font-display text-lg text-text-primary">
                {category.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredScripts = result.scripts.filter((script) => {
    if (selectedCategory !== "all" && script.categoryKey !== selectedCategory) {
      return false;
    }

    if (!normalizedQuery) return true;

    const haystack = [
      script.title,
      script.author ?? "",
      script.year ?? "",
      script.fileName,
      script.categoryLabel,
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });

  return (
    <div className="space-y-10 lg:space-y-12">
      {/* Tab filter kategori naskah */}
      <div
        role="tablist"
        aria-label="Filter kategori Bank Naskah"
        className="flex flex-nowrap items-center gap-x-6 overflow-x-auto no-scrollbar border-b border-border-subtle -mx-5 px-5 sm:mx-0 sm:px-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedCategory === "all"}
          onClick={() => setSelectedCategory("all")}
          className={`shrink-0 whitespace-nowrap min-h-[44px] pb-3 text-xs font-medium uppercase tracking-[0.12em] border-b-2 transition-colors duration-200 -mb-[1px] ${
            selectedCategory === "all"
              ? "border-accent-red text-text-primary"
              : "border-transparent text-text-secondary hover:text-text-primary"
          }`}
        >
          <span>Semua</span>
          <span className="numeric-tabular ml-1.5 text-[11px] text-text-muted">
            ({result.scripts.length})
          </span>
        </button>

        {result.categories.map((category) => {
          const isActive = selectedCategory === category.key;
          return (
            <button
              key={category.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedCategory(category.key)}
              className={`shrink-0 whitespace-nowrap min-h-[44px] pb-3 text-xs font-medium uppercase tracking-[0.12em] border-b-2 transition-colors duration-200 -mb-[1px] ${
                isActive
                  ? "border-accent-red text-text-primary"
                  : "border-transparent text-text-secondary hover:text-text-primary"
              }`}
            >
              <span>{category.label.replace(/^Naskah\s+/i, "")}</span>
              <span className="numeric-tabular ml-1.5 text-[11px] text-text-muted">
                ({category.count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Bar Pencarian Cepat (#201C19 Charcoal Warm) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-4 lg:gap-x-5 items-center">
        <div className="lg:col-span-7 relative">
          <label htmlFor="script-bank-search" className="sr-only">
            Cari judul naskah, penulis, atau nama berkas
          </label>
          <input
            id="script-bank-search"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Cari judul naskah, penulis, tahun, atau nama berkas..."
            className="w-full min-h-[48px] px-4 pr-20 bg-elevated border border-border-subtle focus:border-border-strong rounded-none text-sm md:text-[15px] text-text-primary placeholder:text-text-muted transition-colors duration-200"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] px-2.5 text-xs font-medium uppercase tracking-[0.12em] text-text-secondary hover:text-text-primary"
            >
              Hapus
            </button>
          ) : null}
        </div>

        <p className="lg:col-span-5 lg:text-right numeric-tabular text-xs uppercase tracking-[0.12em] text-text-secondary">
          Menampilkan {filteredScripts.length} dari {result.scripts.length} naskah PDF
        </p>
      </div>

      {/* Indeks Katalog Baris Terbuka (#302A25 1px) */}
      {filteredScripts.length === 0 ? (
        <div className="border-y border-border-subtle py-14 text-center space-y-2">
          <p className="font-display text-2xl text-text-primary">
            Naskah tidak ditemukan
          </p>
          <p className="text-sm text-text-secondary">
            Tidak ada berkas PDF yang cocok dengan kata kunci atau kategori yang
            dipilih.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border-subtle border-y border-border-subtle">
          {filteredScripts.map((script, idx) => {
            const sizeLabel = formatFileSize(script.sizeBytes);
            const dateLabel = formatModifiedDate(script.modifiedTime);

            return (
              <li
                key={script.id}
                className="py-5 md:py-6 px-3 -mx-3 grid grid-cols-1 lg:grid-cols-12 gap-y-4 lg:gap-x-5 items-center hover:bg-elevated transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <div className="lg:col-span-1 hidden lg:block">
                  <span className="numeric-tabular text-xs text-text-muted">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                </div>

                <div className="lg:col-span-7 space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium uppercase tracking-[0.12em]">
                    <span className="text-accent-gold">
                      {script.categoryLabel}
                    </span>
                    {script.year ? (
                      <span className="numeric-tabular text-text-secondary">
                        · {script.year}
                      </span>
                    ) : null}
                    {sizeLabel ? (
                      <span className="numeric-tabular text-text-muted">
                        · PDF {sizeLabel}
                      </span>
                    ) : (
                      <span className="text-text-muted">· PDF</span>
                    )}
                    {dateLabel ? (
                      <span className="numeric-tabular text-text-muted hidden sm:inline">
                        · {dateLabel}
                      </span>
                    ) : null}
                  </div>

                  <h2 className="font-display font-medium text-xl md:text-2xl leading-[1.2] text-text-primary break-words">
                    {script.title}
                  </h2>

                  {script.author ? (
                    <p className="text-sm text-text-secondary">
                      Penulis: {script.author}
                    </p>
                  ) : null}
                </div>

                <div className="lg:col-span-4 grid grid-cols-2 sm:flex items-center lg:justify-end gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveScript(script)}
                    className="inline-flex items-center justify-center min-h-[44px] px-4 border border-border-strong bg-transparent text-xs font-medium uppercase tracking-[0.12em] text-text-primary hover:border-accent-red hover:bg-accent-red hover:text-text-primary transition-colors duration-200"
                  >
                    Baca PDF
                  </button>

                  <a
                    href={script.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center min-h-[44px] px-4 border border-border-subtle bg-canvas text-xs font-medium uppercase tracking-[0.12em] text-text-secondary hover:border-border-strong hover:text-text-primary transition-colors duration-200"
                  >
                    Unduh PDF
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Modal Pratinjau PDF (#151210 / #201C19, z-[3020] di atas Top Bar) */}
      {activeScript ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="script-preview-title"
          className="fixed inset-0 z-[3020] flex items-center justify-center p-3 md:p-6 bg-canvas/90"
          onClick={() => setActiveScript(null)}
        >
          <div
            className="w-full max-w-5xl h-[90vh] flex flex-col bg-elevated border border-border-subtle rounded-none"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="p-4 md:px-6 md:py-5 border-b border-border-subtle flex flex-col md:flex-row md:items-center justify-between gap-4 bg-elevated">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium uppercase tracking-[0.12em] text-text-muted">
                  <span className="text-accent-gold">
                    {activeScript.categoryLabel}
                  </span>
                  {activeScript.author ? (
                    <span className="text-text-secondary">
                      · {activeScript.author}
                    </span>
                  ) : null}
                  {activeScript.year ? (
                    <span className="numeric-tabular text-text-secondary">
                      · {activeScript.year}
                    </span>
                  ) : null}
                  {formatFileSize(activeScript.sizeBytes) ? (
                    <span className="numeric-tabular">
                      · {formatFileSize(activeScript.sizeBytes)}
                    </span>
                  ) : null}
                </div>
                <h3
                  id="script-preview-title"
                  className="font-display font-medium text-xl md:text-2xl leading-[1.2] text-text-primary truncate"
                >
                  {activeScript.title}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <a
                  href={activeScript.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center min-h-[44px] px-4 bg-accent-red border border-accent-red text-xs font-medium uppercase tracking-[0.12em] text-text-primary hover:bg-accent-red-dark hover:border-accent-red-dark transition-colors duration-200"
                >
                  Unduh PDF
                </a>
                <a
                  href={activeScript.viewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center min-h-[44px] px-4 border border-border-subtle text-xs font-medium uppercase tracking-[0.12em] text-text-secondary hover:border-border-strong hover:text-text-primary transition-colors duration-200"
                >
                  Tab Baru ↗
                </a>
                <button
                  type="button"
                  onClick={() => setActiveScript(null)}
                  className="inline-flex items-center justify-center min-h-[44px] px-4 border border-border-strong text-xs font-medium uppercase tracking-[0.12em] text-text-primary hover:border-accent-red hover:bg-accent-red hover:text-text-primary transition-colors duration-200"
                >
                  Tutup
                </button>
              </div>
            </div>

            <div className="flex-1 bg-surface-alt relative">
              <iframe
                src={activeScript.previewUrl}
                title={`Pratinjau PDF: ${activeScript.title}`}
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
