"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  AdminEventsData,
  AdminEventWithRelations,
} from "@/lib/queries/admin";
import { slugifyText } from "@/lib/validations/admin";
import { formatDateTimeWib, formatRupiah } from "@/lib/utils/format";
import type { EventStatus, TicketTier } from "@/types/database";

interface EventsManagerClientProps {
  initialData: AdminEventsData;
}

interface EventFormState {
  id: string | null;
  title: string;
  slug: string;
  director: string;
  venue: string;
  status: EventStatus;
  production_id: string;
  poster_url: string;
  synopsis: string;
}

const EMPTY_EVENT_FORM: EventFormState = {
  id: null,
  title: "",
  slug: "",
  director: "",
  venue: "",
  status: "draft",
  production_id: "",
  poster_url: "",
  synopsis: "",
};

const STATUS_META: Record<
  EventStatus,
  { label: string; badgeClass: string }
> = {
  draft: {
    label: "Draf · Belum Tayang",
    badgeClass: "border-border-subtle text-text-muted",
  },
  published: {
    label: "Tayang · Penjualan Dibuka",
    badgeClass: "border-status-valid text-status-valid",
  },
  closed: {
    label: "Selesai · Penjualan Ditutup",
    badgeClass: "border-status-error text-status-error",
  },
};

function toLocalDatetimeInputValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function getPrimarySessionTier(tiers: TicketTier[]): TicketTier | null {
  return tiers.find((t) => t.is_open) ?? tiers[0] ?? null;
}

export function EventsManagerClient({ initialData }: EventsManagerClientProps) {
  const router = useRouter();
  const { events, productions } = initialData;

  const [showEventForm, setShowEventForm] = useState(events.length === 0);
  const [eventForm, setEventForm] = useState<EventFormState>(EMPTY_EVENT_FORM);
  const [isSlugEditedManually, setIsSlugEditedManually] = useState(false);
  const [isSavingEvent, setIsSavingEvent] = useState(false);
  const [isUploadingPoster, setIsUploadingPoster] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  // Form 1-langkah tambah sesi + harga umum + kuota per eventId
  const [sessionDrafts, setSessionDrafts] = useState<
    Record<
      string,
      {
        session_name: string;
        session_datetime: string;
        price: string;
        quota: string;
      }
    >
  >({});

  // Panel inline ubah harga & kuota sesi (atau buat tarif bila sesi lama kosong)
  const [editingPricing, setEditingPricing] = useState<{
    sessionId: string;
    sessionName: string;
    tierId: string | null;
    price: string;
    quota: string;
  } | null>(null);

  const [busyKey, setBusyKey] = useState<string | null>(null);

  const openCreateEvent = () => {
    setEventForm(EMPTY_EVENT_FORM);
    setIsSlugEditedManually(false);
    setShowEventForm(true);
    setFeedback(null);
  };

  const openEditEvent = (ev: AdminEventWithRelations) => {
    setEventForm({
      id: ev.id,
      title: ev.title,
      slug: ev.slug,
      director: ev.director,
      venue: ev.venue,
      status: ev.status,
      production_id: ev.production_id ?? "",
      poster_url: ev.poster_url ?? "",
      synopsis: ev.synopsis,
    });
    setIsSlugEditedManually(true);
    setShowEventForm(true);
    setFeedback(null);
  };

  const handlePosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingPoster(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("folder", "posters");
      fd.append("file", file);

      const res = await fetch("/api/admin/upload-asset", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        ok: boolean;
        url?: string;
        error?: string;
      };

      if (!res.ok || !json.ok || !json.url) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal mengunggah poster.",
        });
      } else {
        setEventForm((prev) => ({ ...prev, poster_url: json.url ?? "" }));
        setFeedback({ type: "success", message: "Poster berhasil diunggah." });
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Gagal terhubung saat mengunggah poster.",
      });
    } finally {
      setIsUploadingPoster(false);
    }
  };

  const handleSaveEvent = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSavingEvent(true);
    setFeedback(null);

    const computedSlug =
      eventForm.slug.trim() || slugifyText(eventForm.title) || "pementasan";

    const payload = {
      title: eventForm.title,
      slug: computedSlug,
      director: eventForm.director,
      venue: eventForm.venue,
      status: eventForm.status,
      production_id: eventForm.production_id || null,
      poster_url: eventForm.poster_url || null,
      synopsis: eventForm.synopsis,
    };

    try {
      const isEdit = Boolean(eventForm.id);
      const res = await fetch(
        isEdit ? `/api/admin/events/${eventForm.id}` : "/api/admin/events",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menyimpan data pementasan.",
        });
        setIsSavingEvent(false);
        return;
      }

      setFeedback({
        type: "success",
        message: isEdit
          ? "Informasi pementasan berhasil diperbarui."
          : "Pementasan baru tersimpan. Sekarang tambahkan jadwal sesi beserta harga & kuotanya di bawah.",
      });
      setShowEventForm(false);
      setEventForm(EMPTY_EVENT_FORM);
      setIsSavingEvent(false);
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        message: "Koneksi terputus saat menyimpan acara.",
      });
      setIsSavingEvent(false);
    }
  };

  const handleQuickToggleEventStatus = async (ev: AdminEventWithRelations) => {
    const nextStatus: EventStatus =
      ev.status === "published" ? "closed" : "published";
    setBusyKey(`status-ev-${ev.id}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/events/${ev.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal mengubah status penjualan acara.",
        });
      } else {
        setFeedback({
          type: "success",
          message:
            nextStatus === "published"
              ? `Penjualan tiket "${ev.title}" sekarang DIBUKA untuk umum.`
              : `Penjualan tiket "${ev.title}" telah DITUTUP.`,
        });
        router.refresh();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteEvent = async (ev: AdminEventWithRelations) => {
    if (
      !window.confirm(
        `Hapus pementasan "${ev.title}" beserta seluruh jadwal sesinya?`
      )
    ) {
      return;
    }

    setBusyKey(`del-ev-${ev.id}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/events/${ev.id}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menghapus pementasan.",
        });
      } else {
        setFeedback({
          type: "success",
          message: `Pementasan "${ev.title}" dihapus.`,
        });
        router.refresh();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddSession = async (eventId: string) => {
    const draft = sessionDrafts[eventId];
    if (
      !draft?.session_name?.trim() ||
      !draft?.session_datetime ||
      draft.price === "" ||
      draft.quota === ""
    ) {
      setFeedback({
        type: "error",
        message:
          "Isi Nama Sesi, Tanggal & Jam, Harga Umum (Rp), dan Kuota Kursi terlebih dahulu.",
      });
      return;
    }

    setBusyKey(`add-sess-${eventId}`);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/events/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event_id: eventId,
          session_name: draft.session_name,
          session_datetime: draft.session_datetime,
          price: Number(draft.price),
          quota: Number(draft.quota),
          is_active: true,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menambah jadwal sesi.",
        });
      } else {
        setSessionDrafts((prev) => ({
          ...prev,
          [eventId]: {
            session_name: "",
            session_datetime: "",
            price: draft.price,
            quota: draft.quota,
          },
        }));
        setFeedback({
          type: "success",
          message:
            "Jadwal sesi beserta harga umum dan kuotanya berhasil ditambahkan dan siap dijual.",
        });
        router.refresh();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleSessionActive = async (
    sessionId: string,
    current: boolean
  ) => {
    setBusyKey(`toggle-sess-${sessionId}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/events/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !current }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal mengubah status sesi.",
        });
      } else {
        router.refresh();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteSession = async (sessionId: string, name: string) => {
    if (!window.confirm(`Hapus jadwal "${name}"?`)) return;
    setBusyKey(`del-sess-${sessionId}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/events/sessions/${sessionId}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menghapus sesi.",
        });
      } else {
        setFeedback({ type: "success", message: `Jadwal "${name}" dihapus.` });
        router.refresh();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleSavePricing = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingPricing) return;

    setBusyKey(`pricing-${editingPricing.sessionId}`);
    setFeedback(null);
    try {
      const url = editingPricing.tierId
        ? `/api/admin/events/tiers/${editingPricing.tierId}`
        : "/api/admin/events/tiers";
      const method = editingPricing.tierId ? "PATCH" : "POST";
      const body = editingPricing.tierId
        ? {
            name: "Tiket Umum",
            price: Number(editingPricing.price),
            quota: Number(editingPricing.quota),
            is_open: true,
          }
        : {
            session_id: editingPricing.sessionId,
            name: "Tiket Umum",
            price: Number(editingPricing.price),
            quota: Number(editingPricing.quota),
            is_open: true,
          };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menyimpan harga dan kuota sesi.",
        });
      } else {
        setEditingPricing(null);
        setFeedback({
          type: "success",
          message: `Harga umum & kuota untuk "${editingPricing.sessionName}" diperbarui.`,
        });
        router.refresh();
      }
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Panduan Singkat Harga Umum vs Pelajar */}
      <div className="border border-border-subtle bg-surface-alt px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-text-secondary leading-[1.6]">
          <strong className="text-text-primary font-medium">
            Cara atur harga:
          </strong>{" "}
          Setiap sesi cukup diisi <strong>1 Harga Umum</strong> dan{" "}
          <strong>Kuota Kursi</strong>. Untuk membedakan harga{" "}
          <span className="text-accent-gold">Pelajar / Mahasiswa</span>, buat
          kode di menu Kupon Diskon.
        </p>
        <Link
          href="/admin/coupons"
          className="text-xs font-medium uppercase tracking-[0.1em] text-accent-gold hover:text-accent-red shrink-0"
        >
          Atur Kupon Pelajar →
        </Link>
      </div>

      {/* Baris Aksi Utama */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="numeric-tabular text-sm text-text-secondary">
          Total Acara Terdaftar: {events.length}
        </p>

        <button
          type="button"
          onClick={() =>
            showEventForm ? setShowEventForm(false) : openCreateEvent()
          }
          className={showEventForm ? "btn-editorial" : "btn-primary-action"}
        >
          {showEventForm ? "Tutup Form Acara" : "+ Buat Acara Baru"}
        </button>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`border p-4 text-sm ${
            feedback.type === "error"
              ? "border-status-error bg-elevated text-text-primary"
              : "border-status-valid bg-elevated text-text-primary"
          }`}
        >
          {feedback.message}
        </div>
      ) : null}

      {/* Form Tambah / Sunting Acara */}
      {showEventForm ? (
        <form
          onSubmit={handleSaveEvent}
          className="border border-border-subtle bg-surface-alt p-6 md:p-8 space-y-6"
        >
          <div className="border-b border-border-subtle pb-4 space-y-1">
            <h2 className="font-display font-medium text-2xl text-text-primary">
              {eventForm.id ? "Sunting Informasi Acara" : "Buat Acara Baru"}
            </h2>
            <p className="text-xs text-text-secondary">
              Isi detail dasar pertunjukan. Jadwal sesi, harga, dan kuota diatur
              tepat setelah acara disimpan.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Judul Pementasan *
              </label>
              <input
                type="text"
                required
                value={eventForm.title}
                onChange={(e) => {
                  const val = e.target.value;
                  setEventForm((prev) => ({
                    ...prev,
                    title: val,
                    slug: !isSlugEditedManually ? slugifyText(val) : prev.slug,
                  }));
                }}
                placeholder="Contoh: SOBRAT (Pentas Keliling 2026)"
                className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
              />
              {eventForm.slug ? (
                <p className="text-[11px] text-text-muted">
                  Tautan otomatis:{" "}
                  <span className="text-text-secondary">
                    /event/{eventForm.slug}
                  </span>
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Status Penjualan
              </label>
              <select
                value={eventForm.status}
                onChange={(e) =>
                  setEventForm((prev) => ({
                    ...prev,
                    status: e.target.value as EventStatus,
                  }))
                }
                className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
              >
                <option value="draft">
                  Draf: disembunyikan dulu (belum bisa dibeli)
                </option>
                <option value="published">
                  Tayang: penjualan dibuka untuk umum
                </option>
                <option value="closed">
                  Selesai: penjualan ditutup (jadi arsip)
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Sutradara
              </label>
              <input
                type="text"
                value={eventForm.director}
                onChange={(e) =>
                  setEventForm((prev) => ({
                    ...prev,
                    director: e.target.value,
                  }))
                }
                placeholder="Nama sutradara"
                className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Lokasi / Gedung Pertunjukan
              </label>
              <input
                type="text"
                value={eventForm.venue}
                onChange={(e) =>
                  setEventForm((prev) => ({ ...prev, venue: e.target.value }))
                }
                placeholder="Gedung Kesenian Kota Tasikmalaya"
                className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
              />
            </div>
          </div>

          {/* Unggah Poster */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            <div className="md:col-span-8 space-y-2">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Poster Pertunjukan (Opsional)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={isUploadingPoster}
                onChange={handlePosterUpload}
                className="block w-full text-xs text-text-secondary file:mr-3 file:min-h-[42px] file:px-3.5 file:border file:border-border-subtle file:bg-elevated file:text-xs file:uppercase file:tracking-[0.08em] file:text-text-primary hover:file:border-accent-red cursor-pointer"
              />
              {isUploadingPoster ? (
                <p className="text-xs text-accent-gold">Mengunggah poster...</p>
              ) : (
                <p className="text-[11px] text-text-muted">
                  Format JPG, PNG, atau WEBP, boleh di atas 5 MB (maks. 20 MB).
                </p>
              )}
            </div>

            {eventForm.poster_url ? (
              <div className="md:col-span-4">
                <div className="relative w-24 aspect-[4/5] bg-elevated border border-border-subtle overflow-hidden">
                  <Image
                    src={eventForm.poster_url}
                    alt="Pratinjau Poster"
                    fill
                    sizes="96px"
                    className="object-cover"
                  />
                </div>
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
              Sinopsis / Ringkasan Cerita
            </label>
            <textarea
              rows={3}
              value={eventForm.synopsis}
              onChange={(e) =>
                setEventForm((prev) => ({ ...prev, synopsis: e.target.value }))
              }
              placeholder="Cerita singkat pementasan yang akan dilihat calon penonton..."
              className="w-full p-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
            />
          </div>

          {/* Opsi Tambahan untuk Kebutuhan Lanjutan */}
          <details className="border border-border-subtle bg-canvas/60 p-4">
            <summary className="cursor-pointer text-xs font-medium uppercase tracking-[0.08em] text-text-secondary select-none">
              Opsi Tambahan (Link Khusus &amp; Tautan Arsip Karya)
            </summary>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
              <div className="space-y-1.5">
                <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                  Alamat Halaman (/event/...)
                </label>
                <input
                  type="text"
                  value={eventForm.slug}
                  onChange={(e) => {
                    setIsSlugEditedManually(true);
                    setEventForm((prev) => ({ ...prev, slug: e.target.value }));
                  }}
                  placeholder="otomatis-dari-judul"
                  className="w-full min-h-[44px] px-3.5 bg-elevated border border-border-subtle text-sm text-text-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                  Hubungkan ke Arsip Karya
                </label>
                <select
                  value={eventForm.production_id}
                  onChange={(e) =>
                    setEventForm((prev) => ({
                      ...prev,
                      production_id: e.target.value,
                    }))
                  }
                  className="w-full min-h-[44px] px-3.5 bg-elevated border border-border-subtle text-sm text-text-primary"
                >
                  <option value="">Tidak perlu dihubungkan</option>
                  {productions.map((prod) => (
                    <option key={prod.id} value={prod.id}>
                      {prod.title} ({prod.year})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </details>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={isSavingEvent || isUploadingPoster}
              className="btn-primary-action"
            >
              {isSavingEvent
                ? "Menyimpan..."
                : eventForm.id
                  ? "Simpan Perubahan"
                  : "Simpan Acara"}
            </button>
            <button
              type="button"
              onClick={() => setShowEventForm(false)}
              className="btn-editorial"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {/* Modal / Panel Inline Ubah Harga & Kuota Sesi */}
      {editingPricing ? (
        <form
          onSubmit={handleSavePricing}
          className="border border-accent-gold bg-elevated p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.1em] text-accent-gold">
                Atur Harga Umum &amp; Kuota Kursi
              </p>
              <h3 className="font-display text-xl text-text-primary">
                {editingPricing.sessionName}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setEditingPricing(null)}
              className="min-h-[36px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-accent-red"
            >
              Batal
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Harga Umum per Tiket (Rp) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={editingPricing.price}
                onChange={(e) =>
                  setEditingPricing((prev) =>
                    prev ? { ...prev, price: e.target.value } : null
                  )
                }
                placeholder="35000"
                className="numeric-tabular w-full min-h-[44px] px-3.5 bg-surface-alt border border-border-subtle text-sm text-text-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Total Kuota Kursi *
              </label>
              <input
                type="number"
                min={0}
                required
                value={editingPricing.quota}
                onChange={(e) =>
                  setEditingPricing((prev) =>
                    prev ? { ...prev, quota: e.target.value } : null
                  )
                }
                placeholder="150"
                className="numeric-tabular w-full min-h-[44px] px-3.5 bg-surface-alt border border-border-subtle text-sm text-text-primary"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busyKey === `pricing-${editingPricing.sessionId}`}
            className="btn-primary-action"
          >
            {busyKey === `pricing-${editingPricing.sessionId}`
              ? "Menyimpan..."
              : "Simpan Harga & Kuota"}
          </button>
        </form>
      ) : null}

      {/* Daftar Acara & Jadwal Sesi */}
      {events.length === 0 ? (
        <div className="border border-border-subtle bg-surface-alt p-10 text-center space-y-2">
          <p className="font-display text-2xl text-text-primary">
            Belum ada acara pementasan
          </p>
          <p className="text-sm text-text-secondary">
            Klik <strong>+ Buat Acara Baru</strong> di atas untuk memulai
            penjualan tiket.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {events.map((ev) => {
            const sessDraft = sessionDrafts[ev.id] ?? {
              session_name: "",
              session_datetime: "",
              price: "35000",
              quota: "150",
            };
            const statusInfo = STATUS_META[ev.status];

            return (
              <section
                key={ev.id}
                className="border border-border-subtle bg-surface-alt p-5 sm:p-6 md:p-8 space-y-6"
              >
                {/* Header Acara */}
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-border-subtle pb-5">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`px-2.5 py-1 border text-[11px] font-medium uppercase tracking-[0.08em] ${statusInfo.badgeClass}`}
                      >
                        {statusInfo.label}
                      </span>
                    </div>

                    <h2 className="font-display font-medium text-2xl md:text-3xl text-text-primary">
                      {ev.title}
                    </h2>
                    <p className="text-xs md:text-sm text-text-secondary">
                      {ev.director ? `Sutradara: ${ev.director} · ` : ""}
                      {ev.venue || "Lokasi belum diisi"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyKey === `status-ev-${ev.id}`}
                      onClick={() => handleQuickToggleEventStatus(ev)}
                      className={`min-h-[40px] px-3.5 border text-xs font-medium uppercase tracking-[0.08em] transition-colors ${
                        ev.status === "published"
                          ? "border-border-strong text-text-primary hover:border-status-error hover:text-status-error"
                          : "bg-accent-red border-accent-red text-white hover:bg-accent-red-dark"
                      }`}
                    >
                      {ev.status === "published"
                        ? "Tutup Penjualan"
                        : "Buka Penjualan"}
                    </button>
                    <Link
                      href={`/event/${ev.slug}`}
                      target="_blank"
                      className="min-h-[40px] px-3 inline-flex items-center border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-text-primary"
                    >
                      Lihat Halaman ↗
                    </Link>
                    <button
                      type="button"
                      onClick={() => openEditEvent(ev)}
                      className="min-h-[40px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-text-primary"
                    >
                      Edit Info
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `del-ev-${ev.id}`}
                      onClick={() => handleDeleteEvent(ev)}
                      className="min-h-[40px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-status-error hover:border-status-error"
                    >
                      Hapus
                    </button>
                  </div>
                </div>

                {/* Daftar Jadwal Sesi */}
                <div className="space-y-4">
                  <h3 className="text-xs font-medium uppercase tracking-[0.1em] text-accent-gold">
                    Jadwal Sesi &amp; Harga Umum ({ev.event_sessions.length})
                  </h3>

                  {ev.event_sessions.length === 0 ? (
                    <p className="text-sm text-text-secondary py-2">
                      Belum ada jadwal sesi. Tambahkan sesi pertama di formulir
                      bawah agar pembeli bisa memesan tiket.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {ev.event_sessions.map((sess) => {
                        const primaryTier = getPrimarySessionTier(
                          sess.ticket_tiers
                        );
                        const used = primaryTier
                          ? primaryTier.reserved_count +
                            primaryTier.sold_count +
                            primaryTier.partner_count
                          : 0;
                        const remaining = primaryTier
                          ? Math.max(0, primaryTier.quota - used)
                          : 0;
                        const isReadyToSell = Boolean(
                          sess.is_active &&
                            primaryTier &&
                            primaryTier.is_open &&
                            remaining > 0
                        );

                        return (
                          <div
                            key={sess.id}
                            className="border border-border-subtle bg-canvas p-4 sm:p-5 space-y-4"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2.5">
                                  <span className="text-base font-medium text-text-primary">
                                    {sess.session_name}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 border text-[10px] font-medium uppercase tracking-[0.08em] ${
                                      isReadyToSell
                                        ? "border-status-valid text-status-valid"
                                        : "border-border-subtle text-text-muted"
                                    }`}
                                  >
                                    {isReadyToSell
                                      ? "Tersedia"
                                      : !sess.is_active
                                        ? "Sesi Ditutup"
                                        : !primaryTier
                                          ? "Belum Ada Harga"
                                          : "Kuota Habis"}
                                  </span>
                                </div>
                                <p className="numeric-tabular text-xs text-text-secondary">
                                  {formatDateTimeWib(sess.session_datetime)}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingPricing({
                                      sessionId: sess.id,
                                      sessionName: sess.session_name,
                                      tierId: primaryTier?.id ?? null,
                                      price: String(primaryTier?.price ?? 35000),
                                      quota: String(primaryTier?.quota ?? 150),
                                    })
                                  }
                                  className="min-h-[38px] px-3 border border-border-strong text-xs font-medium uppercase tracking-[0.08em] text-text-primary hover:border-accent-red hover:text-accent-red"
                                >
                                  {primaryTier
                                    ? "Ubah Harga & Kuota"
                                    : "Atur Harga & Kuota"}
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    busyKey === `toggle-sess-${sess.id}`
                                  }
                                  onClick={() =>
                                    handleToggleSessionActive(
                                      sess.id,
                                      sess.is_active
                                    )
                                  }
                                  className="min-h-[38px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-text-primary"
                                >
                                  {sess.is_active ? "Tutup Sesi" : "Buka Sesi"}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyKey === `del-sess-${sess.id}`}
                                  onClick={() =>
                                    handleDeleteSession(
                                      sess.id,
                                      sess.session_name
                                    )
                                  }
                                  className="min-h-[38px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-status-error hover:border-status-error"
                                >
                                  Hapus
                                </button>
                              </div>
                            </div>

                            {/* Ringkasan Harga & Kuota 1 Baris */}
                            {primaryTier ? (
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-border-subtle text-sm">
                                <div>
                                  <p className="text-[11px] uppercase tracking-[0.08em] text-text-muted">
                                    Harga Umum
                                  </p>
                                  <p className="numeric-tabular mt-0.5 font-medium text-text-primary">
                                    {primaryTier.price === 0
                                      ? "Gratis"
                                      : formatRupiah(primaryTier.price)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[11px] uppercase tracking-[0.08em] text-text-muted">
                                    Total Kuota
                                  </p>
                                  <p className="numeric-tabular mt-0.5 font-medium text-text-primary">
                                    {primaryTier.quota} kursi
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[11px] uppercase tracking-[0.08em] text-text-muted">
                                    Terpakai
                                  </p>
                                  <p className="numeric-tabular mt-0.5 text-xs text-text-secondary">
                                    {primaryTier.sold_count} terjual ·{" "}
                                    {primaryTier.reserved_count} proses ·{" "}
                                    {primaryTier.partner_count} sekolah
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[11px] uppercase tracking-[0.08em] text-text-muted">
                                    Sisa Tiket
                                  </p>
                                  <p className="numeric-tabular mt-0.5 font-medium text-accent-gold">
                                    {remaining} tiket
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs text-status-warn pt-2 border-t border-border-subtle">
                                Harga dan kuota belum diatur. Klik{" "}
                                <strong>Atur Harga &amp; Kuota</strong> agar
                                sesi ini bisa dibeli.
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Form 1-Langkah Tambah Jadwal Sesi Baru (Langsung dengan Harga & Kuota) */}
                  <div className="border border-dashed border-border-subtle bg-canvas/40 p-4 sm:p-5 space-y-3">
                    <p className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">
                      + Tambah Jadwal Sesi Baru
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                      <div className="lg:col-span-3 space-y-1">
                        <label className="block text-[11px] uppercase tracking-[0.08em] text-text-muted">
                          Nama Sesi
                        </label>
                        <input
                          type="text"
                          value={sessDraft.session_name}
                          onChange={(e) =>
                            setSessionDrafts((prev) => ({
                              ...prev,
                              [ev.id]: {
                                ...sessDraft,
                                session_name: e.target.value,
                              },
                            }))
                          }
                          placeholder="Mis. Sesi 3 · Malam"
                          className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary placeholder:text-text-muted"
                        />
                      </div>

                      <div className="lg:col-span-3 space-y-1">
                        <label className="block text-[11px] uppercase tracking-[0.08em] text-text-muted">
                          Tanggal &amp; Jam
                        </label>
                        <input
                          type="datetime-local"
                          value={
                            sessDraft.session_datetime.includes("T")
                              ? sessDraft.session_datetime
                              : toLocalDatetimeInputValue(
                                  sessDraft.session_datetime
                                )
                          }
                          onChange={(e) =>
                            setSessionDrafts((prev) => ({
                              ...prev,
                              [ev.id]: {
                                ...sessDraft,
                                session_datetime: e.target.value,
                              },
                            }))
                          }
                          className="numeric-tabular w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                        />
                      </div>

                      <div className="lg:col-span-2 space-y-1">
                        <label className="block text-[11px] uppercase tracking-[0.08em] text-text-muted">
                          Harga Umum (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={sessDraft.price}
                          onChange={(e) =>
                            setSessionDrafts((prev) => ({
                              ...prev,
                              [ev.id]: { ...sessDraft, price: e.target.value },
                            }))
                          }
                          placeholder="35000"
                          className="numeric-tabular w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                        />
                      </div>

                      <div className="lg:col-span-2 space-y-1">
                        <label className="block text-[11px] uppercase tracking-[0.08em] text-text-muted">
                          Kuota Kursi
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={sessDraft.quota}
                          onChange={(e) =>
                            setSessionDrafts((prev) => ({
                              ...prev,
                              [ev.id]: { ...sessDraft, quota: e.target.value },
                            }))
                          }
                          placeholder="150"
                          className="numeric-tabular w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                        />
                      </div>

                      <div className="lg:col-span-2">
                        <button
                          type="button"
                          disabled={busyKey === `add-sess-${ev.id}`}
                          onClick={() => handleAddSession(ev.id)}
                          className="w-full min-h-[44px] px-4 border border-border-strong bg-elevated text-xs font-medium uppercase tracking-[0.08em] text-text-primary hover:bg-accent-red hover:border-accent-red hover:text-white transition-colors"
                        >
                          {busyKey === `add-sess-${ev.id}`
                            ? "Menyimpan..."
                            : "+ Tambah"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
