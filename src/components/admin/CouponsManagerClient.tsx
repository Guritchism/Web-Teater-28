"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatDateTimeWib, formatRupiah } from "@/lib/utils/format";
import type {
  CouponDiscountType,
  Event,
  TicketCoupon,
} from "@/types/database";

interface CouponsManagerClientProps {
  initialCoupons: TicketCoupon[];
  events: Array<Pick<Event, "id" | "title" | "status">>;
}

const DISCOUNT_TYPE_LABELS: Record<CouponDiscountType, string> = {
  fixed_price: "Harga Khusus per Tiket (Rp)",
  amount_off: "Potongan Nominal per Tiket (Rp)",
  percent_off: "Potongan Persen (%)",
};

function formatCouponRule(coupon: TicketCoupon): string {
  if (coupon.discount_type === "fixed_price") {
    return coupon.discount_value === 0
      ? "Gratis (Rp 0 / tiket)"
      : `Harga khusus ${formatRupiah(coupon.discount_value)} / tiket`;
  }
  if (coupon.discount_type === "amount_off") {
    return `Potongan ${formatRupiah(coupon.discount_value)} / tiket`;
  }
  return `Diskon ${coupon.discount_value}% / tiket`;
}

function simulatePrice(
  sampleBasePrice: number,
  discountType: CouponDiscountType,
  rawValue: string
): number {
  const value = Math.max(0, Number(rawValue) || 0);
  if (discountType === "fixed_price") {
    return Math.min(sampleBasePrice, value);
  }
  if (discountType === "amount_off") {
    return Math.max(0, sampleBasePrice - value);
  }
  const pct = Math.min(100, value);
  return Math.max(0, Math.round((sampleBasePrice * (100 - pct)) / 100));
}

export function CouponsManagerClient({
  initialCoupons,
  events,
}: CouponsManagerClientProps) {
  const router = useRouter();
  const [coupons, setCoupons] = useState<TicketCoupon[]>(initialCoupons);

  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [discountType, setDiscountType] =
    useState<CouponDiscountType>("fixed_price");
  const [discountValue, setDiscountValue] = useState("25000");
  const [eventId, setEventId] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const eventTitleMap = new Map(events.map((ev) => [ev.id, ev.title]));
  const simulatedResult = simulatePrice(35000, discountType, discountValue);

  const applyPreset = (preset: "student" | "half" | "free") => {
    setFeedback(null);
    if (preset === "student") {
      setCode("PELAJAR28");
      setLabel("Tarif Pelajar / Mahasiswa");
      setDiscountType("fixed_price");
      setDiscountValue("25000");
    } else if (preset === "half") {
      setCode("PROMO50");
      setLabel("Diskon Khusus 50%");
      setDiscountType("percent_off");
      setDiscountValue("50");
    } else {
      setCode("GRATIS28");
      setLabel("Akses Gratis / Komunitas");
      setDiscountType("fixed_price");
      setDiscountValue("0");
    }
  };

  const handleCopyCode = async (couponCode: string) => {
    try {
      await navigator.clipboard.writeText(couponCode);
      setCopiedCode(couponCode);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Abaikan bila clipboard ditolak browser
    }
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          label: label.trim(),
          discount_type: discountType,
          discount_value: Number(discountValue),
          event_id: eventId || null,
          max_uses: maxUses.trim() ? Number(maxUses) : null,
          expires_at: expiresAt.trim() || null,
          is_active: true,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        coupon?: TicketCoupon;
        error?: string;
      };

      if (!res.ok || !json.ok || !json.coupon) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal membuat kupon.",
        });
      } else {
        setCoupons((prev) => [json.coupon!, ...prev]);
        setCode("");
        setLabel("");
        setMaxUses("");
        setExpiresAt("");
        setFeedback({
          type: "success",
          message: `Kupon ${json.coupon.code} berhasil dibuat dan langsung bisa digunakan pembeli.`,
        });
        router.refresh();
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Koneksi terputus saat menyimpan kupon.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (coupon: TicketCoupon) => {
    setBusyId(coupon.id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/coupons/${coupon.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !coupon.is_active }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        coupon?: TicketCoupon;
        error?: string;
      };

      if (!res.ok || !json.ok || !json.coupon) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal memperbarui status kupon.",
        });
      } else {
        setCoupons((prev) =>
          prev.map((item) => (item.id === coupon.id ? json.coupon! : item))
        );
        router.refresh();
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Gagal menghubungi server saat mengubah status kupon.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (coupon: TicketCoupon) => {
    const confirmed = window.confirm(
      `Hapus kupon "${coupon.code}"? Pesanan yang sudah memakai kupon ini tetap tercatat aman.`
    );
    if (!confirmed) return;

    setBusyId(coupon.id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/coupons/${coupon.id}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { ok: boolean; error?: string };

      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menghapus kupon.",
        });
      } else {
        setCoupons((prev) => prev.filter((item) => item.id !== coupon.id));
        setFeedback({
          type: "success",
          message: `Kupon ${coupon.code} telah dihapus.`,
        });
        router.refresh();
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Gagal menghubungi server saat menghapus kupon.",
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-10">
      {feedback ? (
        <div
          role="alert"
          className={`border p-4 text-sm ${
            feedback.type === "error"
              ? "border-status-error bg-elevated text-text-primary"
              : "border-status-valid bg-elevated text-text-primary"
          }`}
        >
          {feedback.message}
        </div>
      ) : null}

      {/* Form Buat Kupon Baru */}
      <form
        onSubmit={handleCreate}
        className="border border-border-subtle bg-surface-alt p-6 md:p-8 space-y-6"
      >
        <div className="space-y-3 border-b border-border-subtle pb-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl text-text-primary">
              Buat Kode Kupon Baru
            </h2>
            <p className="text-xs text-text-secondary">
              Bagikan kode ini ke pelajar, mahasiswa, atau komunitas agar mereka
              mendapat harga berbeda saat memesan tiket.
            </p>
          </div>

          {/* Template Cepat 1-Klik */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] uppercase tracking-[0.1em] text-text-muted mr-1">
              Isi Cepat:
            </span>
            <button
              type="button"
              onClick={() => applyPreset("student")}
              className="min-h-[34px] px-3 border border-border-subtle bg-elevated text-xs text-text-secondary hover:border-accent-gold hover:text-accent-gold transition-colors"
            >
              Tarif Pelajar (Rp 25.000)
            </button>
            <button
              type="button"
              onClick={() => applyPreset("half")}
              className="min-h-[34px] px-3 border border-border-subtle bg-elevated text-xs text-text-secondary hover:border-accent-gold hover:text-accent-gold transition-colors"
            >
              Diskon 50%
            </button>
            <button
              type="button"
              onClick={() => applyPreset("free")}
              className="min-h-[34px] px-3 border border-border-subtle bg-elevated text-xs text-text-secondary hover:border-accent-gold hover:text-accent-gold transition-colors"
            >
              Tiket Gratis (Rp 0)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <div className="space-y-1.5">
            <label
              htmlFor="coupon-code"
              className="block text-xs font-medium uppercase tracking-[0.1em] text-text-secondary"
            >
              Kode Kupon *
            </label>
            <input
              id="coupon-code"
              type="text"
              required
              value={code}
              onChange={(e) =>
                setCode(e.target.value.toUpperCase().replace(/\s+/g, ""))
              }
              placeholder="Contoh: PELAJAR28"
              className="numeric-tabular w-full min-h-[44px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm uppercase text-text-primary placeholder:text-text-muted placeholder:normal-case"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="coupon-label"
              className="block text-xs font-medium uppercase tracking-[0.1em] text-text-secondary"
            >
              Nama Tarif / Keterangan *
            </label>
            <input
              id="coupon-label"
              type="text"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Contoh: Tarif Pelajar / Mahasiswa"
              className="w-full min-h-[44px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary placeholder:text-text-muted"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="coupon-type"
              className="block text-xs font-medium uppercase tracking-[0.1em] text-text-secondary"
            >
              Cara Hitung Harga *
            </label>
            <select
              id="coupon-type"
              value={discountType}
              onChange={(e) =>
                setDiscountType(e.target.value as CouponDiscountType)
              }
              className="w-full min-h-[44px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
            >
              {(Object.keys(DISCOUNT_TYPE_LABELS) as CouponDiscountType[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {DISCOUNT_TYPE_LABELS[key]}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="coupon-value"
              className="block text-xs font-medium uppercase tracking-[0.1em] text-text-secondary"
            >
              {discountType === "percent_off"
                ? "Persentase Diskon (1–100%) *"
                : discountType === "fixed_price"
                  ? "Harga Baru per Tiket (Rp) *"
                  : "Potongan per Tiket (Rp) *"}
            </label>
            <input
              id="coupon-value"
              type="number"
              required
              min={0}
              max={discountType === "percent_off" ? 100 : 10000000}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="numeric-tabular w-full min-h-[44px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="coupon-event"
              className="block text-xs font-medium uppercase tracking-[0.1em] text-text-secondary"
            >
              Berlaku Untuk Acara
            </label>
            <select
              id="coupon-event"
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
            >
              <option value="">Semua Acara</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="coupon-max-uses"
              className="block text-xs font-medium uppercase tracking-[0.1em] text-text-secondary"
            >
              Batas Pemakaian (Opsional)
            </label>
            <input
              id="coupon-max-uses"
              type="number"
              min={1}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              placeholder="Kosongkan = bebas dipakai"
              className="numeric-tabular w-full min-h-[44px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary placeholder:text-text-muted"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="coupon-expires"
              className="block text-xs font-medium uppercase tracking-[0.1em] text-text-secondary"
            >
              Batas Tanggal Berlaku (Opsional)
            </label>
            <input
              id="coupon-expires"
              type="datetime-local"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="numeric-tabular w-full min-h-[44px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
            />
          </div>
        </div>

        {/* Simulasi Harga Live agar Admin Yakin Sebelum Simpan */}
        <div className="border border-border-subtle bg-canvas px-4 py-3 text-xs text-text-secondary">
          <strong className="text-text-primary font-medium">
            Simulasi harga:
          </strong>{" "}
          Jika harga umum{" "}
          <span className="numeric-tabular text-text-primary">Rp 35.000</span>,
          pembeli yang memasukkan kupon ini akan membayar{" "}
          <span className="numeric-tabular font-medium text-accent-gold">
            {simulatedResult === 0
              ? "Gratis (Rp 0)"
              : `${formatRupiah(simulatedResult)} / tiket`}
          </span>
          .
        </div>

        <div className="pt-1">
          <button
            type="submit"
            disabled={isSaving}
            className="btn-primary-action"
          >
            {isSaving ? "Menyimpan Kupon..." : "Simpan & Aktifkan Kupon"}
          </button>
        </div>
      </form>

      {/* Daftar Kupon Tersimpan */}
      <div className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-2xl text-text-primary">
            Daftar Kupon ({coupons.length})
          </h2>
        </div>

        {coupons.length === 0 ? (
          <div className="border border-border-subtle bg-surface-alt p-6 text-sm text-text-secondary">
            Belum ada kode kupon yang dibuat.
          </div>
        ) : (
          <div className="divide-y divide-border-subtle border border-border-subtle bg-surface-alt">
            {coupons.map((coupon) => {
              const scopeName = coupon.event_id
                ? eventTitleMap.get(coupon.event_id) ?? "Acara Terkait"
                : "Semua Acara";
              const isBusy = busyId === coupon.id;

              return (
                <div
                  key={coupon.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="numeric-tabular text-base font-medium tracking-[0.06em] text-accent-gold">
                        {coupon.code}
                      </span>
                      <span
                        className={`px-2 py-0.5 border text-[10px] font-medium uppercase tracking-[0.12em] ${
                          coupon.is_active
                            ? "border-status-valid text-status-valid"
                            : "border-border-subtle text-text-muted"
                        }`}
                      >
                        {coupon.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-text-primary">
                      {coupon.label} ·{" "}
                      <span className="numeric-tabular text-text-secondary font-normal">
                        {formatCouponRule(coupon)}
                      </span>
                    </p>

                    <p className="numeric-tabular text-xs text-text-muted">
                      Berlaku di: {scopeName} · Sudah dipakai:{" "}
                      {coupon.used_count}
                      {coupon.max_uses !== null
                        ? ` / ${coupon.max_uses} tiket`
                        : " tiket"}
                      {coupon.expires_at
                        ? ` · s/d ${formatDateTimeWib(coupon.expires_at)}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(coupon.code)}
                      className="min-h-[38px] px-3.5 border border-border-strong text-xs font-medium uppercase tracking-[0.08em] text-text-primary hover:border-accent-gold hover:text-accent-gold transition-colors"
                    >
                      {copiedCode === coupon.code ? "Tersalin" : "Salin Kode"}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleActive(coupon)}
                      className="min-h-[38px] px-3.5 border border-border-subtle text-xs font-medium uppercase tracking-[0.08em] text-text-secondary hover:text-text-primary hover:border-border-strong transition-colors disabled:opacity-40"
                    >
                      {coupon.is_active ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(coupon)}
                      className="min-h-[38px] px-3.5 border border-status-error/60 text-xs font-medium uppercase tracking-[0.08em] text-status-error hover:bg-status-error hover:text-text-primary transition-colors disabled:opacity-40"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
