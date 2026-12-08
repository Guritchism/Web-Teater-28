"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type {
  EventSessionWithTiers,
  EventWithSessions,
  TicketTierWithRemaining,
} from "@/lib/queries/public";
import type { CouponDiscountType } from "@/types/database";
import { formatDateTimeWib, formatRupiah } from "@/lib/utils/format";

interface EventCheckoutClientProps {
  event: EventWithSessions;
}

interface CheckoutApiResponse {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  redirect_url?: string;
}

interface AppliedCouponState {
  code: string;
  label: string;
  discount_type: CouponDiscountType;
  discount_value: number;
}

interface ValidateCouponApiResponse {
  ok: boolean;
  error?: string;
  coupon?: {
    code: string;
    label: string;
    discount_type: CouponDiscountType;
    discount_value: number;
    original_unit_price: number;
    final_unit_price: number;
    discount_per_ticket: number;
    total_discount: number;
    final_subtotal: number;
  };
}

function getPrimarySessionTier(
  session: EventSessionWithTiers | null
): TicketTierWithRemaining | null {
  if (!session || session.tiers.length === 0) return null;
  return (
    session.tiers.find((t) => t.is_open && t.remaining_quota > 0) ??
    session.tiers.find((t) => t.is_open) ??
    session.tiers[0] ??
    null
  );
}

function computeDiscountedUnitPrice(
  originalPrice: number,
  coupon: AppliedCouponState | null
): number {
  if (!coupon) return originalPrice;
  if (coupon.discount_type === "fixed_price") {
    return Math.min(originalPrice, Math.max(0, coupon.discount_value));
  }
  if (coupon.discount_type === "amount_off") {
    return Math.max(0, originalPrice - coupon.discount_value);
  }
  const pct = Math.min(100, Math.max(0, coupon.discount_value));
  return Math.max(0, Math.round((originalPrice * (100 - pct)) / 100));
}

export function EventCheckoutClient({ event }: EventCheckoutClientProps) {
  const router = useRouter();

  const initialSession =
    event.sessions.find((s) => s.has_open_tiers) ?? event.sessions[0] ?? null;

  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    initialSession?.id ?? ""
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [institution, setInstitution] = useState("");
  const [attendeeNames, setAttendeeNames] = useState<string[]>([
    "",
    "",
    "",
    "",
    "",
  ]);

  // State kupon harga (mis. Tarif Pelajar / Mahasiswa)
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponState | null>(
    null
  );
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Record<string, string[] | undefined>
  >({});

  const selectedSession =
    event.sessions.find((s) => s.id === selectedSessionId) ??
    event.sessions[0] ??
    null;

  const activeTierRaw = getPrimarySessionTier(selectedSession);
  const activeTier =
    activeTierRaw && activeTierRaw.is_open && activeTierRaw.remaining_quota > 0
      ? activeTierRaw
      : null;

  const maxQuantity = activeTier
    ? Math.min(5, Math.max(1, activeTier.remaining_quota))
    : 1;
  const effectiveQuantity = Math.min(quantity, maxQuantity);

  const handleSelectSession = (sessionId: string) => {
    setSelectedSessionId(sessionId);
    setQuantity(1);
    setErrorMessage(null);
    setCouponError(null);
  };

  const handleAttendeeChange = (index: number, value: string) => {
    setAttendeeNames((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const handleApplyCoupon = async () => {
    const cleanCode = couponInput.trim().toUpperCase();
    if (!cleanCode) {
      setCouponError("Masukkan kode kupon terlebih dahulu.");
      return;
    }
    if (!selectedSession || !activeTier) {
      setCouponError("Pilih sesi pertunjukan yang tersedia terlebih dahulu.");
      return;
    }

    setIsValidatingCoupon(true);
    setCouponError(null);

    try {
      const res = await fetch("/api/ticketing/validate-coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: selectedSession.id,
          tier_id: activeTier.id,
          quantity: effectiveQuantity,
          coupon_code: cleanCode,
        }),
      });
      const json = (await res.json()) as ValidateCouponApiResponse;
      if (!res.ok || !json.ok || !json.coupon) {
        setAppliedCoupon(null);
        setCouponError(json.error ?? "Kode kupon tidak dapat digunakan.");
      } else {
        setAppliedCoupon({
          code: json.coupon.code,
          label: json.coupon.label,
          discount_type: json.coupon.discount_type,
          discount_value: json.coupon.discount_value,
        });
        setCouponInput(json.coupon.code);
        setCouponError(null);
      }
    } catch {
      setCouponError("Gagal memverifikasi kupon. Periksa koneksi Anda.");
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError(null);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedSession || !activeTier) {
      setErrorMessage("Pilih sesi pertunjukan yang masih tersedia.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setFieldErrors({});
    setCouponError(null);

    // Pencegahan lupa klik "Terapkan": jika kolom kupon terisi tapi belum diterapkan,
    // validasi otomatis terlebih dahulu agar pembeli tidak tidak sengaja membayar harga penuh.
    let couponCodeToSubmit = appliedCoupon?.code;
    const typedCode = couponInput.trim().toUpperCase();
    if (!couponCodeToSubmit && typedCode) {
      try {
        const valRes = await fetch("/api/ticketing/validate-coupon", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            session_id: selectedSession.id,
            tier_id: activeTier.id,
            quantity: effectiveQuantity,
            coupon_code: typedCode,
          }),
        });
        const valJson = (await valRes.json()) as ValidateCouponApiResponse;
        if (!valRes.ok || !valJson.ok || !valJson.coupon) {
          setCouponError(
            valJson.error ??
              "Kode kupon tidak valid. Hapus kode atau periksa kembali ejaannya."
          );
          setIsSubmitting(false);
          return;
        }
        setAppliedCoupon({
          code: valJson.coupon.code,
          label: valJson.coupon.label,
          discount_type: valJson.coupon.discount_type,
          discount_value: valJson.coupon.discount_value,
        });
        couponCodeToSubmit = valJson.coupon.code;
      } catch {
        setCouponError("Gagal memeriksa kupon. Periksa koneksi Anda.");
        setIsSubmitting(false);
        return;
      }
    }

    try {
      const response = await fetch("/api/ticketing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: selectedSession.id,
          tier_id: activeTier.id,
          quantity: effectiveQuantity,
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_email: customerEmail,
          institution,
          attendee_names: attendeeNames.slice(0, effectiveQuantity),
          coupon_code: couponCodeToSubmit || undefined,
        }),
      });

      const json = (await response.json()) as CheckoutApiResponse;
      if (!response.ok || !json.ok || !json.redirect_url) {
        setErrorMessage(
          json.error ?? "Gagal membuat pesanan. Periksa kembali data Anda."
        );
        if (json.fieldErrors) {
          setFieldErrors(json.fieldErrors);
        }
        setIsSubmitting(false);
        return;
      }

      router.push(json.redirect_url);
    } catch {
      setErrorMessage(
        "Koneksi terputus saat membuat pesanan. Silakan periksa jaringan Anda dan coba lagi."
      );
      setIsSubmitting(false);
    }
  };

  if (event.status === "closed" || event.sessions.length === 0) {
    return (
      <div className="border border-border-subtle bg-canvas p-6 sm:p-10 max-w-2xl space-y-3">
        <h2 className="font-display font-medium text-2xl md:text-3xl text-text-primary">
          Penjualan tiket pementasan ini telah ditutup.
        </h2>
        <p className="text-sm md:text-[15px] text-text-secondary leading-[1.68]">
          Terima kasih atas antusiasme Anda. Bila Anda sudah memiliki pesanan
          yang tercatat, silakan gunakan halaman Cek Tiket untuk membuka kartu
          e-tiket Anda.
        </p>
      </div>
    );
  }

  const baseUnitPrice = activeTier?.price ?? 0;
  const finalUnitPrice = computeDiscountedUnitPrice(
    baseUnitPrice,
    appliedCoupon
  );
  const originalSubtotal = baseUnitPrice * effectiveQuantity;
  const finalSubtotal = finalUnitPrice * effectiveQuantity;
  const totalDiscount = Math.max(0, originalSubtotal - finalSubtotal);

  return (
    <div className="space-y-8">
      {/* Panduan 3 Langkah Ringkas agar Pembeli Langsung Paham Alurnya */}
      <ol
        aria-label="Tahapan pemesanan tiket"
        className="grid grid-cols-1 sm:grid-cols-3 gap-3 border border-border-subtle bg-canvas p-4"
      >
        <li className="flex items-center gap-3">
          <span className="numeric-tabular size-7 shrink-0 bg-accent-red text-white text-xs font-medium flex items-center justify-center">
            1
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-text-primary">
              Pilih Jadwal &amp; Isi Data
            </p>
            <p className="text-[11px] text-text-muted">
              Masukkan kupon pelajar bila punya
            </p>
          </div>
        </li>
        <li className="flex items-center gap-3 opacity-80">
          <span className="numeric-tabular size-7 shrink-0 border border-border-strong text-text-secondary text-xs font-medium flex items-center justify-center">
            2
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-text-secondary">
              Transfer &amp; Kirim Bukti
            </p>
            <p className="text-[11px] text-text-muted">
              Batas waktu pembayaran 60 menit
            </p>
          </div>
        </li>
        <li className="flex items-center gap-3 opacity-80">
          <span className="numeric-tabular size-7 shrink-0 border border-border-strong text-text-secondary text-xs font-medium flex items-center justify-center">
            3
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-text-secondary">
              E-Tiket QR Terbit
            </p>
            <p className="text-[11px] text-text-muted">
              Siap disimpan &amp; dipindai di pintu
            </p>
          </div>
        </li>
      </ol>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-10 lg:gap-x-10 items-start">
      {/* Pilih sesi pertunjukan */}
      <div className="lg:col-span-6 space-y-5">
        <div className="space-y-1.5">
          <h2 className="font-display font-medium text-[28px] lg:text-[34px] leading-[1.1] text-text-primary">
            Pilih Sesi Pertunjukan
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary">
            Sistem Free Seating (tanpa nomor kursi). Harga umum tertera di tiap
            sesi; masukkan kode kupon di formulir untuk tarif pelajar/khusus.
          </p>
        </div>

        <div className="divide-y divide-border-subtle border-y border-border-subtle">
          {event.sessions.map((session) => {
            const tier = getPrimarySessionTier(session);
            const isAvailable = Boolean(
              tier && tier.is_open && tier.remaining_quota > 0
            );
            const isSelected = selectedSession?.id === session.id;
            const isLowStock =
              isAvailable && tier && tier.remaining_quota <= 10;

            return (
              <button
                key={session.id}
                type="button"
                onClick={() => handleSelectSession(session.id)}
                className={`w-full text-left py-5 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] border-l-2 ${
                  isSelected
                    ? "bg-elevated border-l-accent-red"
                    : "bg-transparent border-l-transparent hover:bg-elevated/60"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <p className="text-base font-medium text-text-primary">
                      {session.session_name}
                    </p>
                    {isLowStock ? (
                      <span className="badge-gold">Sisa Terbatas</span>
                    ) : null}
                  </div>
                  <p className="numeric-tabular text-xs sm:text-sm text-text-secondary">
                    {formatDateTimeWib(session.session_datetime)}
                  </p>
                  <p className="numeric-tabular text-xs text-text-muted">
                    {isAvailable && tier
                      ? `Tersisa ${tier.remaining_quota} tiket`
                      : "Kuota penuh / ditutup"}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:flex-col sm:items-end gap-1.5 shrink-0">
                  <span className="numeric-tabular text-lg font-medium text-text-primary">
                    {!tier
                      ? "-"
                      : tier.price === 0
                        ? "Gratis"
                        : formatRupiah(tier.price)}
                  </span>
                  <span
                    className={`text-xs font-medium uppercase tracking-[0.14em] ${
                      !isAvailable
                        ? "text-status-error"
                        : isSelected
                          ? "text-accent-gold"
                          : "text-text-muted"
                    }`}
                  >
                    {!isAvailable ? "Ditutup" : isSelected ? "Dipilih" : "Pilih"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Kolom Kanan: Data Pemesan, Kode Kupon & Checkout */}
      <div className="lg:col-span-6">
        <form
          onSubmit={handleSubmit}
          className="border border-border-subtle bg-canvas p-5 sm:p-7 md:p-8 space-y-6"
        >
          <div className="border-b border-border-subtle pb-4 space-y-2">
            <h2 className="font-display font-medium text-2xl lg:text-[28px] leading-[1.15] text-text-primary">
              Data Pemesan
            </h2>
            {selectedSession && activeTier ? (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-elevated border border-border-subtle px-3.5 py-2.5 text-xs">
                <span className="text-text-primary font-medium">
                  {selectedSession.session_name}
                </span>
                <span className="numeric-tabular text-accent-gold font-medium">
                  {formatRupiah(finalUnitPrice)} / tiket
                </span>
              </div>
            ) : null}
          </div>

          {!activeTier ? (
            <p className="text-sm text-text-secondary py-4 leading-[1.65]">
              Sesi yang dipilih sedang penuh atau ditutup. Silakan pilih sesi
              pertunjukan lain yang masih tersedia.
            </p>
          ) : (
            <>
              {/* Jumlah Tiket (1–5) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium uppercase tracking-[0.12em] text-text-secondary">
                    Jumlah Tiket (Maks. 5)
                  </label>
                  <span className="numeric-tabular text-xs text-text-muted">
                    Tersisa {activeTier.remaining_quota}
                  </span>
                </div>

                <div className="flex items-center border border-border-subtle bg-elevated w-full">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={effectiveQuantity <= 1}
                    aria-label="Kurangi jumlah tiket"
                    className="min-h-[48px] w-14 flex items-center justify-center border-r border-border-subtle text-lg text-text-primary hover:bg-accent-red hover:text-text-primary disabled:opacity-35 transition-colors duration-200"
                  >
                    −
                  </button>
                  <span className="numeric-tabular flex-1 text-center text-base font-medium text-text-primary">
                    {effectiveQuantity} Tiket
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((q) => Math.min(maxQuantity, q + 1))
                    }
                    disabled={effectiveQuantity >= maxQuantity}
                    aria-label="Tambah jumlah tiket"
                    className="min-h-[48px] w-14 flex items-center justify-center border-l border-border-subtle text-lg text-text-primary hover:bg-accent-red hover:text-text-primary disabled:opacity-35 transition-colors duration-200"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Data Penanggung Jawab */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-name"
                    className="block text-xs font-medium uppercase tracking-[0.12em] text-text-secondary"
                  >
                    Nama Lengkap *
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Contoh: Nadia Kusuma"
                    className="w-full min-h-[48px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary placeholder:text-text-muted"
                  />
                  {fieldErrors.customer_name?.[0] ? (
                    <p className="text-xs text-status-error">
                      {fieldErrors.customer_name[0]}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-phone"
                    className="block text-xs font-medium uppercase tracking-[0.12em] text-text-secondary"
                  >
                    Nomor WhatsApp *
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="numeric-tabular w-full min-h-[48px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary placeholder:text-text-muted"
                  />
                  {fieldErrors.customer_phone?.[0] ? (
                    <p className="text-xs text-status-error">
                      {fieldErrors.customer_phone[0]}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-email"
                    className="block text-xs font-medium uppercase tracking-[0.12em] text-text-secondary"
                  >
                    Email (Untuk Kirim E-Tiket) *
                  </label>
                  <input
                    id="checkout-email"
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full min-h-[48px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary placeholder:text-text-muted"
                  />
                  {fieldErrors.customer_email?.[0] ? (
                    <p className="text-xs text-status-error">
                      {fieldErrors.customer_email[0]}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-institution"
                    className="block text-xs font-medium uppercase tracking-[0.12em] text-text-secondary"
                  >
                    Asal Sekolah / Kampus / Umum *
                  </label>
                  <input
                    id="checkout-institution"
                    type="text"
                    required
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    placeholder="Contoh: Universitas Siliwangi / Umum"
                    className="w-full min-h-[48px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary placeholder:text-text-muted"
                  />
                  {fieldErrors.institution?.[0] ? (
                    <p className="text-xs text-status-error">
                      {fieldErrors.institution[0]}
                    </p>
                  ) : null}
                </div>
              </div>

              {/* Kode Kupon (Tarif Pelajar / Mahasiswa / Promo Admin) */}
              <div className="pt-4 border-t border-border-subtle space-y-2.5">
                <label
                  htmlFor="checkout-coupon"
                  className="block text-xs font-medium uppercase tracking-[0.12em] text-text-secondary"
                >
                  Kode Kupon (Opsional, Tarif Pelajar / Khusus)
                </label>

                {appliedCoupon ? (
                  <div className="flex items-center justify-between gap-3 border border-accent-gold/60 bg-elevated px-3.5 py-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="numeric-tabular text-xs font-medium uppercase tracking-[0.12em] text-accent-gold">
                        Kupon Aktif: {appliedCoupon.code}
                      </p>
                      <p className="text-xs text-text-secondary truncate">
                        {appliedCoupon.label} ·{" "}
                        <span className="numeric-tabular text-text-primary">
                          {formatRupiah(finalUnitPrice)} / tiket
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="min-h-[36px] px-3 border border-border-subtle text-[11px] font-medium uppercase tracking-[0.12em] text-text-secondary hover:border-border-strong hover:text-text-primary transition-colors duration-200 shrink-0"
                    >
                      Hapus
                    </button>
                  </div>
                ) : (
                  <div className="flex items-stretch gap-2">
                    <input
                      id="checkout-coupon"
                      type="text"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase());
                        if (couponError) setCouponError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleApplyCoupon();
                        }
                      }}
                      placeholder="Masukkan kode kupon"
                      className="numeric-tabular flex-1 min-h-[48px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm uppercase tracking-[0.06em] text-text-primary placeholder:text-text-muted placeholder:normal-case placeholder:tracking-normal"
                    />
                    <button
                      type="button"
                      onClick={() => void handleApplyCoupon()}
                      disabled={isValidatingCoupon || !couponInput.trim()}
                      className="btn-editorial shrink-0 min-h-[48px]"
                    >
                      {isValidatingCoupon ? "Cek..." : "Terapkan"}
                    </button>
                  </div>
                )}

                {couponError ? (
                  <p role="alert" className="text-xs text-status-error">
                    {couponError}
                  </p>
                ) : null}
              </div>

              {/* Nama Pemegang Tiket Tambahan (Opsional) */}
              {effectiveQuantity > 1 ? (
                <div className="pt-4 border-t border-border-subtle space-y-3">
                  <p className="text-xs font-medium uppercase tracking-[0.12em] text-text-secondary">
                    Nama Pemegang Tiket (Opsional)
                  </p>
                  <p className="text-xs text-text-muted leading-[1.55]">
                    Kosongkan jika belum ada; tiket otomatis menggunakan label{" "}
                    <span className="text-text-secondary">
                      Tamu 2 - {customerName.trim() || "Nama Pemesan"}
                    </span>
                    .
                  </p>

                  <div className="space-y-2.5">
                    {Array.from({ length: effectiveQuantity }).map((_, idx) => {
                      const autoPlaceholder =
                        idx === 0
                          ? customerName.trim() ||
                            "Pemegang Tiket 1 (Penanggung Jawab)"
                          : `Tamu ${idx + 1} - ${customerName.trim() || "Nama Pemesan"}`;
                      return (
                        <input
                          key={idx}
                          type="text"
                          value={attendeeNames[idx] ?? ""}
                          onChange={(e) =>
                            handleAttendeeChange(idx, e.target.value)
                          }
                          placeholder={`Tiket ${idx + 1}: ${autoPlaceholder}`}
                          aria-label={`Nama pemegang tiket ke-${idx + 1}`}
                          className="w-full min-h-[44px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary placeholder:text-text-muted"
                        />
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Ringkasan Nominal Sementara */}
              <div className="pt-5 border-t border-border-subtle space-y-2.5">
                {appliedCoupon && totalDiscount > 0 ? (
                  <>
                    <div className="flex items-baseline justify-between gap-4 text-xs text-text-secondary">
                      <span>
                        Harga Reguler ×{" "}
                        <span className="numeric-tabular">{effectiveQuantity}</span>
                      </span>
                      <span className="numeric-tabular line-through text-text-muted">
                        {formatRupiah(originalSubtotal)}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-4 text-xs">
                      <span className="text-accent-gold">
                        Kupon {appliedCoupon.code} ({appliedCoupon.label})
                      </span>
                      <span className="numeric-tabular text-accent-gold font-medium">
                        −{formatRupiah(totalDiscount)}
                      </span>
                    </div>
                  </>
                ) : null}

                <div className="flex items-baseline justify-between gap-4 text-sm pt-1">
                  <span className="text-text-secondary">
                    Subtotal (
                    <span className="numeric-tabular">{effectiveQuantity}</span>{" "}
                    tiket)
                  </span>
                  <span className="numeric-tabular text-xl font-medium text-text-primary">
                    {finalSubtotal === 0 ? "Gratis" : formatRupiah(finalSubtotal)}
                  </span>
                </div>

                {finalSubtotal > 0 ? (
                  <p className="text-xs text-text-secondary leading-[1.6]">
                    Setelah pesanan dibuat, sistem menambahkan{" "}
                    <span className="text-accent-gold font-medium">
                      kode unik 3 digit
                    </span>{" "}
                    dan mengunci kuota Anda selama{" "}
                    <span className="numeric-tabular text-text-primary">60</span>{" "}
                    menit untuk pembayaran.
                  </p>
                ) : (
                  <p className="text-xs text-text-secondary leading-[1.6]">
                    Pesanan gratis (Rp 0) tetap melalui verifikasi singkat panitia
                    sebelum e-tiket QR Code diterbitkan.
                  </p>
                )}
              </div>

              {errorMessage ? (
                <div
                  role="alert"
                  className="border border-status-error bg-elevated p-3.5 text-xs text-text-primary leading-[1.55]"
                >
                  {errorMessage}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary-action w-full"
              >
                {isSubmitting
                  ? "Memproses Pesanan..."
                  : finalSubtotal === 0
                    ? "Buat Pesanan Gratis"
                    : "Buat Pesanan & Lanjut Bayar"}
              </button>
            </>
          )}
        </form>
      </div>
      </div>
    </div>
  );
}
