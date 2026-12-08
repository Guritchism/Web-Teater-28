"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type {
  AdminActiveCouponOption,
  AdminOrderRow,
  AdminOrdersData,
  AdminSessionTierOption,
} from "@/lib/queries/admin";
import {
  formatDateTimeWib,
  formatRupiah,
  splitTransferAmount,
} from "@/lib/utils/format";
import { toWhatsappInternationalPhone } from "@/lib/validations/ticketing";
import type { BookingStatus } from "@/types/database";

interface OrdersManagerClientProps {
  initialData: AdminOrdersData;
}

type StatusFilter = "all" | BookingStatus;

const STATUS_TABS: Array<{ key: StatusFilter; label: string }> = [
  { key: "waiting_verification", label: "Perlu Dicek" },
  { key: "pending", label: "Belum Transfer" },
  { key: "paid", label: "Lunas" },
  { key: "rejected", label: "Minta Kirim Ulang" },
  { key: "expired", label: "Waktu Habis" },
  { key: "cancelled", label: "Dibatalkan" },
  { key: "all", label: "Semua" },
];

const STATUS_DISPLAY: Record<
  BookingStatus,
  { label: string; badgeClass: string }
> = {
  waiting_verification: {
    label: "Perlu Dicek",
    badgeClass: "border-accent-gold text-accent-gold",
  },
  pending: {
    label: "Belum Transfer",
    badgeClass: "border-border-subtle text-text-secondary",
  },
  rejected: {
    label: "Minta Kirim Ulang",
    badgeClass: "border-status-warn text-status-warn",
  },
  paid: {
    label: "Lunas",
    badgeClass: "border-status-valid text-status-valid",
  },
  expired: {
    label: "Waktu Habis",
    badgeClass: "border-border-subtle text-text-muted",
  },
  cancelled: {
    label: "Dibatalkan",
    badgeClass: "border-status-error text-status-error",
  },
};

function getPrimaryOpenTier(sess: AdminSessionTierOption | null) {
  if (!sess) return null;
  return (
    sess.tiers.find((t) => t.is_open && t.remaining_quota > 0) ??
    sess.tiers.find((t) => t.is_open) ??
    null
  );
}

function computeOtsUnitPrice(
  basePrice: number,
  coupon: AdminActiveCouponOption | null
): number {
  if (!coupon) return basePrice;
  if (coupon.discount_type === "fixed_price") {
    return Math.min(basePrice, Math.max(0, coupon.discount_value));
  }
  if (coupon.discount_type === "amount_off") {
    return Math.max(0, basePrice - coupon.discount_value);
  }
  const pct = Math.min(100, Math.max(0, coupon.discount_value));
  return Math.max(0, Math.round((basePrice * (100 - pct)) / 100));
}

export function OrdersManagerClient({ initialData }: OrdersManagerClientProps) {
  const router = useRouter();
  const { orders, sessionOptions, activeCoupons } = initialData;

  const hasWaitingOrders = orders.some(
    (o) => o.status === "waiting_verification"
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    hasWaitingOrders ? "waiting_verification" : "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "error" | "success" | "warn";
    message: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modal Pratinjau Bukti Transfer + Verifikasi 1-Layar
  const [proofModal, setProofModal] = useState<{
    order: AdminOrderRow;
    signedUrl: string;
  } | null>(null);

  // Modal Tolak / Batalkan
  const [rejectModal, setRejectModal] = useState<{
    order: AdminOrderRow;
    action: "reject" | "cancel";
    reason: string;
  } | null>(null);

  // Modal Edit Email & Kirim Ulang
  const [emailModal, setEmailModal] = useState<{
    order: AdminOrderRow;
    email: string;
  } | null>(null);

  // Modal Kasir Tunai (OTS) Cepat
  const firstOpenSession =
    sessionOptions.find(
      (s) => s.is_active && Boolean(getPrimaryOpenTier(s))
    ) ??
    sessionOptions[0] ??
    null;

  const [showOtsModal, setShowOtsModal] = useState(false);
  const [otsSessionId, setOtsSessionId] = useState(
    firstOpenSession?.session_id ?? ""
  );
  const [otsCouponCode, setOtsCouponCode] = useState("");
  const [otsQuantity, setOtsQuantity] = useState(1);
  const [otsName, setOtsName] = useState("");
  const [otsInstitution, setOtsInstitution] = useState("Umum");
  const [otsPhone, setOtsPhone] = useState("");
  const [otsAutoCheckin, setOtsAutoCheckin] = useState(true);
  const [isSubmittingOts, setIsSubmittingOts] = useState(false);

  const selectedOtsSession =
    sessionOptions.find((s) => s.session_id === otsSessionId) ?? null;
  const selectedOtsTier = getPrimaryOpenTier(selectedOtsSession);
  const eligibleOtsCoupons = activeCoupons.filter(
    (c) => !c.event_id || c.event_id === selectedOtsSession?.event_id
  );
  const selectedOtsCoupon =
    eligibleOtsCoupons.find((c) => c.code === otsCouponCode) ?? null;
  const otsUnitPrice = computeOtsUnitPrice(
    selectedOtsTier?.price ?? 0,
    selectedOtsCoupon
  );
  const otsTotalCash = otsUnitPrice * otsQuantity;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredOrders = orders.filter((order) => {
    if (statusFilter !== "all" && order.status !== statusFilter) return false;
    if (!normalizedQuery) return true;
    const haystack = [
      order.booking_code,
      order.customer_name,
      order.customer_email,
      order.customer_phone,
      order.institution,
      order.event_title,
      order.coupon_code ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });

  const handleOpenProof = async (order: AdminOrderRow) => {
    setBusyId(`proof-${order.id}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/proof`);
      const json = (await res.json()) as {
        ok: boolean;
        signed_url?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.signed_url) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal memuat foto bukti transfer.",
        });
      } else {
        setProofModal({
          order,
          signedUrl: json.signed_url,
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async (
    order: AdminOrderRow,
    skipConfirm = false
  ): Promise<boolean> => {
    if (
      !skipConfirm &&
      !window.confirm(
        `Setujui pesanan ${order.booking_code} atas nama ${order.customer_name} (${formatRupiah(order.total_amount)}) sebagai LUNAS?`
      )
    ) {
      return false;
    }

    setBusyId(`approve-${order.id}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/approve`, {
        method: "POST",
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: string;
        emailStatus?: { status: string; message: string };
      };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menyetujui pesanan.",
        });
        return false;
      }

      const emailInfo = json.emailStatus;
      setFeedback({
        type: emailInfo?.status === "failed" ? "warn" : "success",
        message: `Pesanan ${order.booking_code} disetujui LUNAS dan e-tiket sudah terbit. ${emailInfo?.message ?? ""}`,
      });
      setProofModal(null);
      router.refresh();
      return true;
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectOrCancelSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    if (!rejectModal) return;

    if (
      rejectModal.action === "cancel" &&
      !window.confirm(
        `Yakin batalkan permanen pesanan ${rejectModal.order.booking_code}? Kuota tiket akan dikembalikan agar bisa dibeli orang lain.`
      )
    ) {
      return;
    }

    setBusyId(`reject-${rejectModal.order.id}`);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/orders/${rejectModal.order.id}/reject`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: rejectModal.action,
            reason: rejectModal.reason,
          }),
        }
      );
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal memperbarui status pesanan.",
        });
      } else {
        setFeedback({
          type: "success",
          message:
            rejectModal.action === "reject"
              ? `Pesanan ${rejectModal.order.booking_code} diminta kirim ulang bukti transfer (+30 menit tambahan waktu).`
              : `Pesanan ${rejectModal.order.booking_code} dibatalkan dan kuota kursi sudah dikembalikan.`,
        });
        setRejectModal(null);
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleResendEmailSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    if (!emailModal) return;

    setBusyId(`email-${emailModal.order.id}`);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/orders/${emailModal.order.id}/resend-email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ customer_email: emailModal.email }),
        }
      );
      const json = (await res.json()) as {
        ok: boolean;
        error?: string;
        emailStatus?: { status: string; message: string };
      };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal mengirim ulang email e-tiket.",
        });
      } else {
        setFeedback({
          type: json.emailStatus?.status === "failed" ? "warn" : "success",
          message:
            json.emailStatus?.message ?? "Email e-tiket berhasil dikirim ulang.",
        });
        setEmailModal(null);
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleOtsSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedOtsTier) {
      setFeedback({
        type: "error",
        message: "Sesi yang dipilih tidak memiliki kuota tiket yang terbuka.",
      });
      return;
    }

    setIsSubmittingOts(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/orders/ots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: otsSessionId,
          tier_id: selectedOtsTier.id,
          quantity: otsQuantity,
          customer_name: otsName,
          institution: otsInstitution || "Umum",
          customer_phone: otsPhone,
          coupon_code: otsCouponCode || undefined,
          auto_checkin: otsAutoCheckin,
        }),
      });

      const json = (await res.json()) as {
        ok: boolean;
        error?: string;
        booking?: { booking_code: string };
      };

      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal mencatat penjualan tunai.",
        });
      } else {
        setFeedback({
          type: "success",
          message: `Penjualan tunai ${json.booking?.booking_code ?? ""} tercatat lunas (${formatRupiah(otsTotalCash)}).`,
        });
        setOtsName("");
        setOtsPhone("");
        setOtsQuantity(1);
        setOtsCouponCode("");
        setShowOtsModal(false);
        router.refresh();
      }
    } finally {
      setIsSubmittingOts(false);
    }
  };

  const buildWhatsappHref = (order: AdminOrderRow): string | null => {
    const waPhone = toWhatsappInternationalPhone(order.customer_phone);
    if (!waPhone || waPhone.length < 10) return null;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const bookingLink = `${origin}/booking/${order.access_token}`;
    const msg = encodeURIComponent(
      `Halo ${order.customer_name}, berikut tautan resmi pesanan tiket UKM Teater 28 (${order.booking_code} - ${order.event_title}): ${bookingLink}`
    );
    return `https://wa.me/${waPhone}?text=${msg}`;
  };

  const proofAmountParts = proofModal
    ? splitTransferAmount(
        proofModal.order.total_amount,
        proofModal.order.unique_code
      )
    : null;

  return (
    <div className="space-y-6">
      {/* Baris Pencarian & Tombol Kasir Tunai */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode booking, nama pembeli, No. WA, atau kupon..."
            className="w-full min-h-[46px] px-4 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary placeholder:text-text-muted"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowOtsModal(true)}
          className="btn-primary-action shrink-0"
        >
          + Catat Jual Tunai (Lokasi)
        </button>
      </div>

      {/* Tab Status Bahasa Sehari-Hari */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-border-subtle">
        {STATUS_TABS.map((tab) => {
          const count =
            tab.key === "all"
              ? orders.length
              : orders.filter((o) => o.status === tab.key).length;
          const active = statusFilter === tab.key;
          const isHighlight =
            tab.key === "waiting_verification" && count > 0;

          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`min-h-[42px] pb-2.5 text-xs md:text-sm border-b-2 -mb-[1px] transition-colors ${
                active
                  ? "border-accent-red text-text-primary font-medium"
                  : "border-transparent text-text-secondary hover:text-accent-red"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`numeric-tabular ml-1.5 text-xs ${
                  isHighlight ? "text-accent-gold font-medium" : "text-text-muted"
                }`}
              >
                ({count})
              </span>
            </button>
          );
        })}
      </div>

      {feedback ? (
        <div
          role="status"
          className={`border p-4 text-sm ${
            feedback.type === "error"
              ? "border-status-error bg-elevated text-text-primary"
              : feedback.type === "warn"
                ? "border-status-warn bg-elevated text-text-primary"
                : "border-status-valid bg-elevated text-text-primary"
          }`}
        >
          {feedback.message}
        </div>
      ) : null}

      {/* Daftar Pesanan */}
      {filteredOrders.length === 0 ? (
        <div className="border border-border-subtle bg-surface-alt p-10 text-center space-y-2">
          <p className="text-sm text-text-primary font-medium">
            {statusFilter === "waiting_verification"
              ? "Tidak ada bukti transfer yang menunggu verifikasi."
              : "Tidak ada pesanan pada kategori ini."}
          </p>
          {statusFilter !== "all" ? (
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className="text-xs uppercase tracking-[0.08em] text-accent-gold hover:text-accent-red"
            >
              Lihat Semua Pesanan →
            </button>
          ) : null}
        </div>
      ) : (
        <div className="divide-y divide-border-subtle border-y border-border-subtle">
          {filteredOrders.map((order) => {
            const waHref = buildWhatsappHref(order);
            const statusInfo = STATUS_DISPLAY[order.status];
            const canVerify =
              order.status === "pending" ||
              order.status === "waiting_verification" ||
              order.status === "rejected";

            return (
              <article
                key={order.id}
                className="py-5 px-4 bg-surface-alt/60 hover:bg-elevated/40 transition-colors space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="numeric-tabular text-base font-medium text-text-primary">
                        {order.booking_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 border text-[10px] font-medium uppercase tracking-[0.08em] ${statusInfo.badgeClass}`}
                      >
                        {statusInfo.label}
                      </span>
                      <span className="px-2 py-0.5 border border-border-subtle text-[10px] uppercase tracking-[0.08em] text-text-secondary">
                        {order.channel === "ots"
                          ? "Kasir Tunai"
                          : "Online (Transfer)"}
                      </span>
                      {order.coupon_code ? (
                        <span className="px-2 py-0.5 border border-accent-gold/60 text-[10px] font-medium uppercase tracking-[0.08em] text-accent-gold">
                          Kupon {order.coupon_code}
                        </span>
                      ) : null}
                      <span className="numeric-tabular text-xs text-text-muted">
                        {formatDateTimeWib(order.created_at)}
                      </span>
                    </div>

                    <p className="text-sm text-text-primary font-medium">
                      {order.customer_name}{" "}
                      <span className="text-text-secondary font-normal">
                        ({order.institution || "Umum"})
                      </span>
                    </p>

                    <p className="text-xs text-text-secondary">
                      <span className="numeric-tabular">
                        {order.customer_phone}
                      </span>{" "}
                      · {order.customer_email}
                    </p>

                    <p className="text-xs text-text-secondary">
                      {order.event_title} · {order.session_name} ·{" "}
                      <span className="text-text-primary font-medium">
                        <span className="numeric-tabular">{order.quantity}</span>{" "}
                        tiket
                      </span>
                      {order.coupon_label ? (
                        <span className="text-accent-gold">
                          {" "}
                          · {order.coupon_label}
                        </span>
                      ) : null}
                    </p>

                    {order.rejection_reason ? (
                      <p className="text-xs text-status-warn">
                        Catatan panitia: {order.rejection_reason}
                      </p>
                    ) : null}
                  </div>

                  <div className="text-left lg:text-right space-y-1 shrink-0">
                    <p className="numeric-tabular text-xl font-medium text-text-primary">
                      {order.total_amount === 0
                        ? "Gratis (Rp 0)"
                        : formatRupiah(order.total_amount)}
                    </p>
                    {order.unique_code > 0 ? (
                      <p className="numeric-tabular text-xs text-accent-gold">
                        Kode unik +{String(order.unique_code).padStart(3, "0")}
                      </p>
                    ) : null}
                    {order.discount_amount > 0 ? (
                      <p className="numeric-tabular text-[11px] text-text-muted">
                        Potongan kupon −{formatRupiah(order.discount_amount)}
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* Tombol Aksi */}
                <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-border-subtle">
                  {order.has_payment_proof ? (
                    <button
                      type="button"
                      disabled={busyId === `proof-${order.id}`}
                      onClick={() => handleOpenProof(order)}
                      className={`min-h-[40px] px-3.5 border text-xs font-medium uppercase tracking-[0.08em] transition-colors ${
                        order.status === "waiting_verification"
                          ? "bg-accent-red border-accent-red text-white hover:bg-accent-red-dark"
                          : "border-border-strong text-text-primary hover:border-accent-red hover:text-accent-red"
                      }`}
                    >
                      {busyId === `proof-${order.id}`
                        ? "Membuka..."
                        : order.status === "waiting_verification"
                          ? "Cek Bukti Transfer"
                          : "Lihat Bukti"}
                    </button>
                  ) : null}

                  {canVerify ? (
                    <>
                      <button
                        type="button"
                        disabled={busyId === `approve-${order.id}`}
                        onClick={() => void handleApprove(order)}
                        className={`min-h-[40px] px-3.5 border text-xs font-medium uppercase tracking-[0.08em] transition-colors ${
                          !order.has_payment_proof
                            ? "bg-accent-red border-accent-red text-white hover:bg-accent-red-dark"
                            : "border-status-valid text-status-valid hover:bg-status-valid hover:text-canvas"
                        }`}
                      >
                        {busyId === `approve-${order.id}`
                          ? "Memproses..."
                          : "Setujui Lunas"}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setRejectModal({
                            order,
                            action: "reject",
                            reason: "",
                          })
                        }
                        className="min-h-[40px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-status-warn hover:border-status-warn"
                      >
                        Minta Kirim Ulang
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setRejectModal({
                            order,
                            action: "cancel",
                            reason: "",
                          })
                        }
                        className="min-h-[40px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-status-error hover:border-status-error"
                      >
                        Batalkan
                      </button>
                    </>
                  ) : null}

                  {order.status === "paid" && order.channel === "public" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setEmailModal({
                          order,
                          email: order.customer_email,
                        })
                      }
                      className="min-h-[40px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-text-primary hover:border-border-strong"
                    >
                      Kirim Ulang Email
                    </button>
                  ) : null}

                  {waHref ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 inline-flex items-center border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-accent-red hover:border-accent-red"
                    >
                      Hubungi WA ↗
                    </a>
                  ) : null}

                  <a
                    href={`/booking/${order.access_token}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3 inline-flex items-center text-xs uppercase tracking-[0.08em] text-text-muted hover:text-text-primary ml-auto"
                  >
                    Halaman Tiket ↗
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* MODAL VERIFIKASI 1-LAYAR: FOTO BUKTI + NOMINAL TARGET + TOMBOL SETUJUI */}
      {proofModal && proofAmountParts ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-surface-alt/90"
          onClick={() => setProofModal(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-elevated border border-border-subtle p-5 sm:p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-border-subtle pb-4">
              <div className="space-y-1">
                <p className="text-[11px] uppercase tracking-[0.12em] text-accent-gold">
                  Cocokkan Bukti Transfer
                </p>
                <h3 className="font-display text-2xl text-text-primary">
                  {proofModal.order.customer_name}{" "}
                  <span className="numeric-tabular text-base text-text-secondary font-sans">
                    ({proofModal.order.booking_code})
                  </span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setProofModal(null)}
                className="min-h-[40px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-accent-red shrink-0"
              >
                Tutup
              </button>
            </div>

            {/* Ringkasan Nominal yang Harus Cocok */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border border-border-subtle bg-surface-alt p-4">
              <div className="space-y-0.5">
                <p className="text-[11px] uppercase tracking-[0.1em] text-text-muted">
                  Nominal yang Seharusnya Masuk
                </p>
                <p className="numeric-tabular text-2xl font-medium text-text-primary">
                  <span>{proofAmountParts.prefix}</span>
                  {proofAmountParts.suffix ? (
                    <span className="text-accent-gold underline decoration-accent-gold underline-offset-4">
                      {proofAmountParts.suffix}
                    </span>
                  ) : null}
                </p>
              </div>
              <div className="space-y-0.5 text-xs text-text-secondary">
                <p className="text-text-primary font-medium">
                  {proofModal.order.event_title} ·{" "}
                  {proofModal.order.session_name}
                </p>
                <p className="numeric-tabular">
                  {proofModal.order.quantity} tiket
                  {proofModal.order.coupon_code
                    ? ` · Kupon ${proofModal.order.coupon_code} (${proofModal.order.coupon_label ?? ""})`
                    : " · Harga Umum"}
                </p>
              </div>
            </div>

            <div className="bg-surface-alt border border-border-subtle p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={proofModal.signedUrl}
                alt={`Bukti transfer ${proofModal.order.booking_code}`}
                className="w-full max-h-[52vh] object-contain mx-auto"
              />
            </div>

            {/* Aksi Langsung dari Dalam Modal */}
            {(proofModal.order.status === "pending" ||
              proofModal.order.status === "waiting_verification" ||
              proofModal.order.status === "rejected") && (
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-border-subtle">
                <button
                  type="button"
                  disabled={busyId === `approve-${proofModal.order.id}`}
                  onClick={() => void handleApprove(proofModal.order, true)}
                  className="btn-primary-action flex-1"
                >
                  {busyId === `approve-${proofModal.order.id}`
                    ? "Memproses..."
                    : "Bukti Cocok, Setujui Lunas"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetOrder = proofModal.order;
                    setProofModal(null);
                    setRejectModal({
                      order: targetOrder,
                      action: "reject",
                      reason: "",
                    });
                  }}
                  className="min-h-[46px] px-4 border border-status-warn text-xs font-medium uppercase tracking-[0.08em] text-status-warn hover:bg-surface-alt"
                >
                  Minta Kirim Ulang
                </button>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* MODAL MINTA KIRIM ULANG / BATALKAN */}
      {rejectModal ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-surface-alt/90"
          onClick={() => setRejectModal(null)}
        >
          <form
            onSubmit={handleRejectOrCancelSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-elevated border border-border-subtle p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h3 className="font-display text-xl text-text-primary">
                {rejectModal.action === "reject"
                  ? "Minta Pembeli Kirim Ulang Bukti"
                  : "Batalkan Pesanan Permanen"}
              </h3>
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="text-xs uppercase tracking-[0.08em] text-text-muted hover:text-accent-red"
              >
                Tutup
              </button>
            </div>

            <p className="text-xs text-text-secondary leading-[1.6]">
              Pesanan{" "}
              <span className="numeric-tabular text-text-primary font-medium">
                {rejectModal.order.booking_code}
              </span>{" "}
              ({rejectModal.order.customer_name}):{" "}
              {rejectModal.action === "reject"
                ? "Pembeli diberi tambahan waktu 30 menit untuk mengunggah ulang foto bukti transfer yang jelas."
                : "Pesanan dibatalkan permanen dan kursi langsung dikembalikan ke sistem."}
            </p>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Alasan untuk Pembeli *
              </label>
              <textarea
                rows={3}
                required
                minLength={3}
                value={rejectModal.reason}
                onChange={(e) =>
                  setRejectModal((prev) =>
                    prev ? { ...prev, reason: e.target.value } : null
                  )
                }
                placeholder={
                  rejectModal.action === "reject"
                    ? "Contoh: Foto bukti buram / nominal belum sesuai 3 digit terakhir."
                    : "Contoh: Pembeli membatalkan pesanan."
                }
                className="w-full p-3 bg-surface-alt border border-border-subtle text-sm text-text-primary"
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={busyId === `reject-${rejectModal.order.id}`}
                className="btn-primary-action"
              >
                {rejectModal.action === "reject"
                  ? "Kirim Permintaan"
                  : "Ya, Batalkan Pesanan"}
              </button>
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="btn-editorial"
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* MODAL KIRIM ULANG EMAIL E-TIKET */}
      {emailModal ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-surface-alt/90"
          onClick={() => setEmailModal(null)}
        >
          <form
            onSubmit={handleResendEmailSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-elevated border border-border-subtle p-6 space-y-5"
          >
            <h3 className="font-display text-xl text-text-primary border-b border-border-subtle pb-3">
              Kirim Ulang E-Tiket ke Email
            </h3>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Alamat Email Pembeli ({emailModal.order.booking_code}) *
              </label>
              <input
                type="email"
                required
                value={emailModal.email}
                onChange={(e) =>
                  setEmailModal((prev) =>
                    prev ? { ...prev, email: e.target.value } : null
                  )
                }
                className="w-full min-h-[44px] px-3 bg-surface-alt border border-border-subtle text-sm text-text-primary"
              />
              <p className="text-[11px] text-text-muted">
                Jika sebelumnya pembeli salah ketik email, Anda bisa perbaiki
                langsung di sini.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={busyId === `email-${emailModal.order.id}`}
                className="btn-primary-action"
              >
                {busyId === `email-${emailModal.order.id}`
                  ? "Mengirim..."
                  : "Kirim Ulang E-Tiket"}
              </button>
              <button
                type="button"
                onClick={() => setEmailModal(null)}
                className="btn-editorial"
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Modal kasir tunai (OTS) */}
      {showOtsModal ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-surface-alt/90"
          onClick={() => setShowOtsModal(false)}
        >
          <form
            onSubmit={handleOtsSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-elevated border border-border-subtle p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.08em] text-accent-gold">
                  Pembelian Langsung di Lokasi
                </p>
                <h3 className="font-display text-2xl text-text-primary">
                  Kasir Tunai
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowOtsModal(false)}
                className="min-h-[40px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-accent-red"
              >
                Tutup
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                  Pilih Jadwal Sesi *
                </label>
                <select
                  required
                  value={otsSessionId}
                  onChange={(e) => {
                    setOtsSessionId(e.target.value);
                    setOtsCouponCode("");
                  }}
                  className="w-full min-h-[44px] px-3 bg-surface-alt border border-border-subtle text-sm text-text-primary"
                >
                  {sessionOptions.map((sess) => {
                    const tier = getPrimaryOpenTier(sess);
                    return (
                      <option key={sess.session_id} value={sess.session_id}>
                        {sess.event_title} · {sess.session_name}
                        {tier
                          ? ` (${formatRupiah(tier.price)} · Sisa ${tier.remaining_quota})`
                          : " (Kuota Habis/Tutup)"}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Tarif / Kupon (Opsional)
                  </label>
                  <select
                    value={otsCouponCode}
                    onChange={(e) => setOtsCouponCode(e.target.value)}
                    className="w-full min-h-[44px] px-3 bg-surface-alt border border-border-subtle text-sm text-text-primary"
                  >
                    <option value="">
                      Harga Umum (
                      {selectedOtsTier
                        ? formatRupiah(selectedOtsTier.price)
                        : "-"}
                      )
                    </option>
                    {eligibleOtsCoupons.map((c) => (
                      <option key={c.id} value={c.code}>
                        {c.code} · {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Jumlah Tiket (1–5) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    required
                    value={otsQuantity}
                    onChange={(e) => setOtsQuantity(Number(e.target.value) || 1)}
                    className="numeric-tabular w-full min-h-[44px] px-3 bg-surface-alt border border-border-subtle text-sm text-text-primary"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                  Nama Pembeli *
                </label>
                <input
                  type="text"
                  required
                  value={otsName}
                  onChange={(e) => setOtsName(e.target.value)}
                  placeholder="Nama lengkap pembeli"
                  className="w-full min-h-[44px] px-3 bg-surface-alt border border-border-subtle text-sm text-text-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Asal Sekolah / Kampus / Umum
                  </label>
                  <input
                    type="text"
                    value={otsInstitution}
                    onChange={(e) => setOtsInstitution(e.target.value)}
                    className="w-full min-h-[44px] px-3 bg-surface-alt border border-border-subtle text-sm text-text-primary"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    No. WA (Opsional)
                  </label>
                  <input
                    type="tel"
                    value={otsPhone}
                    onChange={(e) => setOtsPhone(e.target.value)}
                    placeholder="08..."
                    className="numeric-tabular w-full min-h-[44px] px-3 bg-surface-alt border border-border-subtle text-sm text-text-primary"
                  />
                </div>
              </div>

              <label className="flex items-center gap-3 text-sm text-text-primary cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={otsAutoCheckin}
                  onChange={(e) => setOtsAutoCheckin(e.target.checked)}
                  className="size-4 accent-accent-red"
                />
                <span>Langsung catat penonton sudah masuk gedung</span>
              </label>

              {/* Ringkasan Uang Tunai */}
              <div className="border border-accent-gold/50 bg-surface-alt p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.1em] text-text-muted">
                    Total Tunai Diterima
                  </p>
                  <p className="numeric-tabular text-xs text-text-secondary">
                    {otsQuantity} × {formatRupiah(otsUnitPrice)}
                    {selectedOtsCoupon ? ` (${selectedOtsCoupon.label})` : ""}
                  </p>
                </div>
                <p className="numeric-tabular text-2xl font-medium text-accent-gold">
                  {otsTotalCash === 0 ? "Gratis" : formatRupiah(otsTotalCash)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={isSubmittingOts || !selectedOtsTier}
                className="btn-primary-action flex-1"
              >
                {isSubmittingOts ? "Menyimpan..." : "Catat Lunas (Tunai)"}
              </button>
              <button
                type="button"
                onClick={() => setShowOtsModal(false)}
                className="btn-editorial"
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
