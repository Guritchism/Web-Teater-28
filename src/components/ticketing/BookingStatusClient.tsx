"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ORGANIZATION_IDENTITY } from "@/data/organization";
import type { PublicBookingDetail } from "@/lib/queries/ticketing";
import {
  ALLOWED_PAYMENT_PROOF_MIME_TYPES,
  MAX_PAYMENT_PROOF_BYTES,
  type AllowedPaymentProofMime,
} from "@/lib/validations/ticketing";
import { downloadETicketPng } from "@/lib/utils/eticket-canvas";
import {
  compressImageIfNeeded,
  formatFileSizeMb,
} from "@/lib/utils/image-compress";
import {
  formatDateTimeWib,
  formatRupiah,
  splitTransferAmount,
} from "@/lib/utils/format";
import {
  buildTicketCanvasPayload,
  ETicketCard,
} from "@/components/ticketing/ETicketCard";

interface BookingStatusClientProps {
  booking: PublicBookingDetail;
  ticketQrMap: Record<string, string>;
}

const STATUS_META: Record<
  PublicBookingDetail["status"],
  { label: string; borderClass: string; textClass: string }
> = {
  pending: {
    label: "Menunggu Pembayaran",
    borderClass: "border-accent-gold",
    textClass: "text-accent-gold",
  },
  waiting_verification: {
    label: "Menunggu Verifikasi Panitia",
    borderClass: "border-status-warn",
    textClass: "text-status-warn",
  },
  rejected: {
    label: "Bukti Bayar Perlu Diunggah Ulang",
    borderClass: "border-status-error",
    textClass: "text-status-error",
  },
  paid: {
    label: "Lunas · E-Tiket Terbit",
    borderClass: "border-status-valid",
    textClass: "text-status-valid",
  },
  expired: {
    label: "Kedaluwarsa",
    borderClass: "border-status-error",
    textClass: "text-status-error",
  },
  cancelled: {
    label: "Dibatalkan",
    borderClass: "border-status-error",
    textClass: "text-status-error",
  },
};

function PaymentTimer({
  expiresAt,
  onExpire,
}: {
  expiresAt: string;
  onExpire: () => void;
}) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const expiredTriggeredRef = useRef(false);

  useEffect(() => {
    const targetMs = new Date(expiresAt).getTime();

    const tick = () => {
      const diffSec = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      setSecondsLeft(diffSec);
      if (diffSec === 0 && !expiredTriggeredRef.current) {
        expiredTriggeredRef.current = true;
        onExpire();
      }
    };

    const initTimer = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, [expiresAt, onExpire]);

  const formatCountdown = (total: number): string => {
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const mm = String(mins).padStart(2, "0");
    const ss = String(secs).padStart(2, "0");
    return hrs > 0
      ? `${String(hrs).padStart(2, "0")}:${mm}:${ss}`
      : `${mm}:${ss}`;
  };

  return (
    <div className="border border-border-subtle bg-elevated px-5 py-4 md:px-6 md:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-secondary">
          Batas Waktu Pembayaran
        </p>
        <p className="numeric-tabular text-xs md:text-sm text-text-primary">
          Selesaikan sebelum {formatDateTimeWib(expiresAt)}
        </p>
      </div>
      <p
        aria-live="polite"
        className="numeric-tabular text-3xl md:text-4xl font-medium tracking-[0.04em] text-accent-gold"
      >
        {secondsLeft === null ? "--:--" : formatCountdown(secondsLeft)}
      </p>
    </div>
  );
}

export function BookingStatusClient({
  booking,
  ticketQrMap,
}: BookingStatusClientProps) {
  const router = useRouter();
  const [copiedField, setCopiedField] = useState<
    "amount" | "account" | "code" | "link" | null
  >(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressNote, setCompressNote] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);

  const uploadSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleCopy = async (
    text: string,
    field: "amount" | "account" | "code" | "link"
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Abaikan jika clipboard ditolak browser
    }
  };

  const handleRefreshStatus = () => {
    setIsRefreshing(true);
    router.refresh();
    window.setTimeout(() => setIsRefreshing(false), 800);
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setCompressNote(null);
    const file = event.target.files?.[0] ?? null;

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }

    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (
      !ALLOWED_PAYMENT_PROOF_MIME_TYPES.includes(
        file.type as AllowedPaymentProofMime
      )
    ) {
      setSelectedFile(null);
      setUploadError("Format berkas harus JPG, PNG, atau WEBP.");
      return;
    }

    let finalFile = file;
    if (file.size > MAX_PAYMENT_PROOF_BYTES) {
      try {
        const result = await compressImageIfNeeded(file, {
          maxBytes: MAX_PAYMENT_PROOF_BYTES,
          maxDimension: 1600,
        });
        finalFile = result.file;
        if (result.compressed) {
          setCompressNote(
            `Foto otomatis diperkecil dari ${formatFileSizeMb(result.originalSize)} menjadi ${formatFileSizeMb(result.finalSize)} agar cepat diunggah.`
          );
        }
      } catch {
        setSelectedFile(null);
        setUploadError(
          "Ukuran foto terlalu besar dan gagal dikompres otomatis. Coba kirim tangkapan layar yang lebih ringan."
        );
        return;
      }
    }

    setSelectedFile(finalFile);
    setPreviewUrl(URL.createObjectURL(finalFile));
  };

  const handleUploadSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError("Pilih foto bukti transfer terlebih dahulu.");
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append("access_token", booking.access_token);
      formData.append("file", selectedFile);

      const res = await fetch("/api/ticketing/upload-proof", {
        method: "POST",
        body: formData,
      });

      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setUploadError(json.error ?? "Gagal mengunggah bukti pembayaran.");
        setIsUploading(false);
        return;
      }

      setSelectedFile(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      setIsUploading(false);
      router.refresh();
    } catch {
      setUploadError(
        "Koneksi terputus saat mengunggah gambar. Silakan coba lagi."
      );
      setIsUploading(false);
    }
  };

  const handleDownloadAllTickets = async () => {
    setIsDownloadingAll(true);
    try {
      for (const ticket of booking.tickets) {
        const qrDataUrl = ticketQrMap[ticket.ticket_code];
        if (!qrDataUrl) continue;
        await downloadETicketPng(
          buildTicketCanvasPayload({
            ticket,
            eventTitle: booking.event.title,
            director: booking.event.director,
            venue: booking.event.venue,
            sessionName: booking.session.session_name,
            sessionDatetime: booking.session.session_datetime,
            tierName: booking.tier.name,
            qrDataUrl,
          })
        );
        await new Promise((resolve) => window.setTimeout(resolve, 250));
      }
    } finally {
      setIsDownloadingAll(false);
    }
  };

  const statusMeta = STATUS_META[booking.status];
  const amountParts = splitTransferAmount(
    booking.total_amount,
    booking.unique_code
  );
  const waConfirmMessage = encodeURIComponent(
    `Halo Humas UKM Teater 28, saya ingin menanyakan verifikasi pesanan dengan kode booking ${booking.booking_code} (${booking.event.title}).`
  );

  const isFreeOrder = booking.total_amount === 0;
  const activeStepIndex =
    booking.status === "paid"
      ? 4
      : booking.status === "waiting_verification"
        ? 3
        : booking.status === "pending" || booking.status === "rejected"
          ? 2
          : 0;

  return (
    <div className="space-y-10">
      {/* Progress Tracker 4 Tahap untuk Pesanan Aktif */}
      {activeStepIndex > 0 ? (
        <ol
          aria-label="Progres pesanan tiket"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 border border-border-subtle bg-canvas p-4"
        >
          {[
            { num: 1, title: "Pesanan Dibuat" },
            {
              num: 2,
              title: isFreeOrder ? "Konfirmasi Gratis" : "Bayar & Kirim Bukti",
            },
            { num: 3, title: "Dicek Panitia" },
            { num: 4, title: "E-Tiket QR Siap" },
          ].map((step) => {
            const isDone = activeStepIndex > step.num;
            const isCurrent = activeStepIndex === step.num;
            return (
              <li key={step.num} className="flex items-center gap-2.5">
                <span
                  className={`numeric-tabular size-6 shrink-0 text-xs font-medium flex items-center justify-center border ${
                    isDone
                      ? "border-status-valid bg-status-valid text-canvas"
                      : isCurrent
                        ? "border-accent-red bg-accent-red text-white"
                        : "border-border-subtle text-text-muted"
                  }`}
                >
                  {isDone ? "✓" : step.num}
                </span>
                <span
                  className={`text-xs ${
                    isCurrent
                      ? "text-text-primary font-medium"
                      : isDone
                        ? "text-text-secondary"
                        : "text-text-muted"
                  }`}
                >
                  {step.title}
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}

      {/* Header Status Pesanan */}
      <div className="border-b border-border-subtle pb-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
              Kode Booking (Simpan untuk Cek Tiket Kembali)
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <p className="numeric-tabular text-2xl md:text-4xl font-medium tracking-[0.04em] text-text-primary">
                {booking.booking_code}
              </p>
              <button
                type="button"
                onClick={() => void handleCopy(booking.booking_code, "code")}
                className="min-h-[34px] px-3 border border-border-subtle text-[11px] uppercase tracking-[0.1em] text-text-secondary hover:border-border-strong hover:text-text-primary transition-colors"
              >
                {copiedField === "code" ? "Kode Tersalin" : "Salin Kode"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const href =
                    typeof window !== "undefined" ? window.location.href : "";
                  if (href) void handleCopy(href, "link");
                }}
                className="min-h-[34px] px-3 border border-border-subtle text-[11px] uppercase tracking-[0.1em] text-text-secondary hover:border-border-strong hover:text-text-primary transition-colors"
              >
                {copiedField === "link" ? "Tautan Tersalin" : "Salin Tautan"}
              </button>
            </div>
          </div>

          <span
            className={`px-4 py-2 border bg-canvas text-xs font-medium uppercase tracking-[0.12em] ${statusMeta.borderClass} ${statusMeta.textClass}`}
          >
            {statusMeta.label}
          </span>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-4 border-t border-border-subtle text-sm">
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
              Pementasan
            </dt>
            <dd className="mt-1.5 font-display text-lg text-text-primary">
              {booking.event.title}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
              Sesi
            </dt>
            <dd className="mt-1.5 text-text-primary font-medium">
              {booking.session.session_name}
            </dd>
            <dd className="numeric-tabular text-xs text-text-secondary mt-0.5">
              {formatDateTimeWib(booking.session.session_datetime)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
              Tiket &amp; Tarif
            </dt>
            <dd className="mt-1.5 text-text-primary">
              <span className="numeric-tabular font-medium">
                {booking.quantity} tiket
              </span>
              {booking.unit_price !== null ? (
                <span className="numeric-tabular text-xs text-text-secondary">
                  {" "}
                  · {formatRupiah(booking.unit_price)} / tiket
                </span>
              ) : null}
            </dd>
            {booking.coupon_code ? (
              <dd className="text-xs text-accent-gold mt-0.5">
                Kupon {booking.coupon_code}
                {booking.coupon_label ? ` (${booking.coupon_label})` : ""}
                {booking.discount_amount > 0
                  ? ` · Hemat ${formatRupiah(booking.discount_amount)}`
                  : ""}
              </dd>
            ) : null}
          </div>
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
              Pemesan
            </dt>
            <dd className="mt-1.5 text-text-primary">{booking.customer_name}</dd>
            <dd className="numeric-tabular text-xs text-text-secondary mt-0.5">
              {booking.customer_phone}
            </dd>
          </div>
        </dl>
      </div>

      {/* CABANG STATUS 1A: PESANAN GRATIS (RP 0 VIA KUPON) MENUNGGU KONFIRMASI PANITIA */}
      {booking.status === "pending" && isFreeOrder && (
        <div className="border border-accent-gold bg-canvas p-7 md:p-10 space-y-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-accent-gold">
              Pesanan Gratis (Rp 0) · Tidak Perlu Transfer
            </p>
            <h2 className="font-display font-medium text-2xl md:text-3xl text-text-primary">
              Menunggu persetujuan singkat dari panitia
            </h2>
            <p className="text-sm md:text-[15px] text-text-secondary leading-[1.7]">
              Karena menggunakan kupon gratis, Anda tidak perlu melakukan
              transfer maupun mengunggah bukti bayar. Setelah disetujui panitia,
              kartu e-tiket QR Code langsung muncul di halaman ini dan dikirim
              ke <span className="text-text-primary">{booking.customer_email}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-border-subtle">
            <button
              type="button"
              onClick={handleRefreshStatus}
              disabled={isRefreshing}
              className="btn-primary-action"
            >
              {isRefreshing ? "Memeriksa..." : "Periksa Status Terbaru"}
            </button>
            <a
              href={`${ORGANIZATION_IDENTITY.humasWhatsappUrl}?text=${waConfirmMessage}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-editorial"
            >
              Konfirmasi via WhatsApp Humas ↗
            </a>
          </div>
        </div>
      )}

      {/* CABANG STATUS 1B: PENDING / REJECTED BERBAYAR */}
      {((booking.status === "pending" && !isFreeOrder) ||
        booking.status === "rejected") && (
        <div className="space-y-8">
          {booking.status === "rejected" ? (
            <div
              role="alert"
              className="border border-status-error bg-elevated p-6 md:p-7 space-y-3"
            >
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-status-error">
                Bukti Pembayaran Ditolak
              </p>
              <p className="text-sm md:text-base text-text-primary leading-[1.65]">
                {booking.rejection_reason ||
                  "Bukti transfer belum dapat diverifikasi oleh bendahara. Silakan unggah ulang foto bukti yang jelas."}
              </p>
              <button
                type="button"
                onClick={() =>
                  uploadSectionRef.current?.scrollIntoView({
                    behavior: "smooth",
                  })
                }
                className="btn-editorial"
              >
                Unggah Ulang Sekarang ↓
              </button>
            </div>
          ) : null}

          {booking.expires_at ? (
            <PaymentTimer
              expiresAt={booking.expires_at}
              onExpire={() => router.refresh()}
            />
          ) : null}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Instruksi Nominal & Rekening / QRIS (#0C0A09) */}
            <div className="lg:col-span-7 border border-border-subtle bg-canvas p-6 md:p-8 space-y-7">
              <div className="space-y-3 border-b border-border-subtle pb-6">
                <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
                  Total Transfer Tepat Hingga 3 Digit Terakhir
                </p>

                <div className="flex flex-wrap items-center justify-between gap-4">
                  <p className="numeric-tabular text-3xl sm:text-4xl md:text-5xl font-medium tracking-[-0.01em] text-text-primary">
                    <span>{amountParts.prefix}</span>
                    {amountParts.suffix ? (
                      <span className="text-accent-gold underline decoration-accent-gold underline-offset-4">
                        {amountParts.suffix}
                      </span>
                    ) : null}
                  </p>

                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(String(booking.total_amount), "amount")
                    }
                    className="min-h-[44px] px-4 border border-border-strong text-xs font-medium uppercase tracking-[0.12em] text-text-primary hover:border-accent-red hover:bg-accent-red hover:text-text-primary transition-colors duration-200"
                  >
                    {copiedField === "amount" ? "Tersalin" : "Salin Nominal"}
                  </button>
                </div>

                {booking.unique_code > 0 ? (
                  <p className="numeric-tabular text-xs text-text-secondary">
                    Termasuk kode unik{" "}
                    <span className="text-accent-gold font-medium">
                      +{String(booking.unique_code).padStart(3, "0")}
                    </span>{" "}
                    agar verifikasi pembayaran lebih cepat.
                  </p>
                ) : null}
              </div>

              {/* Detail Rekening Panitia */}
              <div className="space-y-4">
                <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
                  Rekening Transfer Resmi
                </p>

                {booking.payment_info.account_number ? (
                  <div className="border border-border-subtle bg-elevated p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-medium uppercase tracking-[0.14em] text-accent-gold">
                        {booking.payment_info.bank_name || "Transfer Bank"}
                      </p>
                      <p className="numeric-tabular text-xl md:text-2xl font-medium text-text-primary">
                        {booking.payment_info.account_number}
                      </p>
                      <p className="text-sm text-text-secondary">
                        a.n. {booking.payment_info.account_holder}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          booking.payment_info.account_number,
                          "account"
                        )
                      }
                      className="min-h-[44px] px-4 border border-border-subtle text-xs font-medium uppercase tracking-[0.12em] text-text-primary hover:border-accent-red hover:bg-accent-red hover:text-text-primary transition-colors duration-200 shrink-0"
                    >
                      {copiedField === "account"
                        ? "Tersalin"
                        : "Salin No. Rekening"}
                    </button>
                  </div>
                ) : (
                  <p className="text-sm text-text-secondary border border-border-subtle bg-elevated p-4">
                    Nomor rekening belum diatur oleh admin. Hubungi Humas
                    WhatsApp (
                    <span className="numeric-tabular text-text-primary">
                      {ORGANIZATION_IDENTITY.humasPhone}
                    </span>
                    ) untuk konfirmasi tujuan transfer.
                  </p>
                )}

                {booking.payment_info.qris_image_url ? (
                  <div className="pt-2 space-y-3">
                    <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
                      Atau Pindai QRIS Panitia
                    </p>
                    {/* WAJIB latar putih solid #FFFFFF */}
                    <div className="bg-white p-3 inline-block">
                      <Image
                        src={booking.payment_info.qris_image_url}
                        alt="QRIS Pembayaran UKM Teater 28"
                        width={240}
                        height={240}
                        className="w-[220px] h-auto object-contain"
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Form Unggah Bukti Bayar (#0C0A09) */}
            <div
              ref={uploadSectionRef}
              className="lg:col-span-5 border border-border-subtle bg-canvas p-6 md:p-8 space-y-5"
            >
              <div className="space-y-1.5 border-b border-border-subtle pb-4">
                <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-accent-gold">
                  Langkah Terakhir
                </p>
                <h2 className="font-display font-medium text-2xl text-text-primary">
                  {booking.status === "rejected"
                    ? "Unggah Ulang Bukti Bayar"
                    : "Unggah Bukti Pembayaran"}
                </h2>
              </div>

              <form onSubmit={handleUploadSubmit} className="space-y-5">
                <div className="space-y-2">
                  <label
                    htmlFor="payment-proof-file"
                    className="block text-xs font-medium uppercase tracking-[0.12em] text-text-secondary"
                  >
                    Foto / Tangkapan Layar Bukti Transfer (JPG/PNG/WEBP ·
                    Otomatis dikompres bila besar)
                  </label>
                  <input
                    id="payment-proof-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleFileChange(e)}
                    className="block w-full text-sm text-text-secondary file:mr-4 file:min-h-[44px] file:px-4 file:border file:border-border-strong file:bg-elevated file:text-xs file:font-medium file:uppercase file:tracking-[0.12em] file:text-text-primary hover:file:border-accent-red hover:file:bg-accent-red hover:file:text-text-primary cursor-pointer"
                  />
                  {compressNote ? (
                    <p className="text-xs text-accent-gold">{compressNote}</p>
                  ) : null}
                </div>

                {previewUrl ? (
                  <div className="space-y-2">
                    <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
                      Pratinjau Gambar
                    </p>
                    <div className="border border-border-subtle bg-elevated p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewUrl}
                        alt="Pratinjau bukti pembayaran"
                        className="w-full max-h-[280px] object-contain mx-auto"
                      />
                    </div>
                  </div>
                ) : null}

                {uploadError ? (
                  <div
                    role="alert"
                    className="border border-status-error bg-elevated p-3.5 text-xs text-text-primary"
                  >
                    {uploadError}
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={!selectedFile || isUploading}
                  className="btn-primary-action w-full"
                >
                  {isUploading
                    ? "Mengunggah Bukti..."
                    : booking.status === "rejected"
                      ? "Unggah Ulang Bukti Pembayaran"
                      : "Kirim Bukti Pembayaran"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* CABANG STATUS 2: WAITING_VERIFICATION */}
      {booking.status === "waiting_verification" && (
        <div className="border border-status-warn bg-canvas p-7 md:p-10 space-y-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-status-warn">
              Bukti Pembayaran Diterima
            </p>
            <h2 className="font-display font-medium text-2xl md:text-3xl text-text-primary">
              Pesanan sedang diverifikasi oleh bendahara panitia
            </h2>
            <p className="text-sm md:text-[15px] text-text-secondary leading-[1.7]">
              Kuota tiket Anda sudah diamankan dan{" "}
              <strong className="text-text-primary font-medium">
                tidak akan hangus otomatis
              </strong>{" "}
              selama proses verifikasi. Setelah lunas dikonfirmasi, e-tiket dan
              QR Code akan muncul di halaman ini serta dikirim ke email{" "}
              <span className="text-text-primary">{booking.customer_email}</span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-border-subtle">
            <div className="text-sm text-text-secondary mr-auto">
              Total transfer tercatat:{" "}
              <span className="numeric-tabular font-medium text-text-primary">
                {formatRupiah(booking.total_amount)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleRefreshStatus}
              disabled={isRefreshing}
              className="btn-primary-action"
            >
              {isRefreshing ? "Memeriksa..." : "Periksa Status Terbaru"}
            </button>

            <a
              href={`${ORGANIZATION_IDENTITY.humasWhatsappUrl}?text=${waConfirmMessage}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-editorial"
            >
              Hubungi Humas WA ↗
            </a>
          </div>
        </div>
      )}

      {/* CABANG STATUS 3: EXPIRED / CANCELLED */}
      {(booking.status === "expired" || booking.status === "cancelled") && (
        <div className="border border-status-error bg-canvas p-7 md:p-10 space-y-5">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-status-error">
              {booking.status === "expired"
                ? "Waktu Pembayaran Habis"
                : "Pesanan Dibatalkan"}
            </p>
            <h2 className="font-display font-medium text-2xl md:text-3xl text-text-primary">
              {booking.status === "expired"
                ? "Batas waktu 60 menit telah berakhir"
                : "Pesanan ini telah dibatalkan oleh panitia"}
            </h2>
            <p className="text-sm md:text-[15px] text-text-secondary leading-[1.68]">
              {booking.status === "cancelled" && booking.rejection_reason
                ? booking.rejection_reason
                : "Kuota tiket telah dikembalikan ke sistem agar dapat dipesan kembali. Silakan lakukan pemesanan ulang apabila kuota masih tersedia."}
            </p>
          </div>

          <div className="pt-2">
            <Link
              href={`/event/${booking.event.slug}`}
              className="btn-primary-action"
            >
              Pesan Ulang Tiket
            </Link>
          </div>
        </div>
      )}

      {/* Status paid: daftar e-tiket dan QR code */}
      {booking.status === "paid" && (
        <div className="space-y-8">
          <div className="border border-status-valid bg-canvas p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-status-valid">
                Pembayaran Terverifikasi
              </p>
              <h2 className="font-display font-medium text-2xl md:text-3xl text-text-primary">
                E-Tiket Resmi Anda Siap Digunakan
              </h2>
              <p className="text-sm text-text-secondary">
                Simpan gambar e-tiket di ponsel Anda sebelum tiba di lokasi
                pertunjukan.
              </p>
            </div>

            {booking.tickets.length > 1 ? (
              <button
                type="button"
                onClick={handleDownloadAllTickets}
                disabled={isDownloadingAll}
                className="btn-primary-action shrink-0"
              >
                {isDownloadingAll
                  ? "Mengunduh Semua..."
                  : `Unduh Semua PNG (${booking.tickets.length})`}
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {booking.tickets.map((ticket) => (
              <ETicketCard
                key={ticket.id}
                ticket={ticket}
                eventTitle={booking.event.title}
                director={booking.event.director}
                venue={booking.event.venue}
                sessionName={booking.session.session_name}
                sessionDatetime={booking.session.session_datetime}
                tierName={booking.tier.name}
                qrDataUrl={ticketQrMap[ticket.ticket_code] ?? ""}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
