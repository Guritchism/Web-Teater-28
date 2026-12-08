"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface LookupResponse {
  ok: boolean;
  error?: string;
  redirect_url?: string;
}

export function LookupFormClient() {
  const router = useRouter();
  const [bookingCode, setBookingCode] = useState("");
  const [contact, setContact] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/ticketing/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_code: bookingCode,
          contact,
        }),
      });

      const json = (await response.json()) as LookupResponse;
      if (!response.ok || !json.ok || !json.redirect_url) {
        setErrorMessage(
          json.error ??
            "Pesanan tidak ditemukan. Pastikan Kode Booking dan No. WhatsApp atau Email benar."
        );
        setIsLoading(false);
        return;
      }

      router.push(json.redirect_url);
    } catch {
      setErrorMessage(
        "Koneksi terputus saat mencari pesanan. Silakan periksa internet Anda."
      );
      setIsLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-xl border border-border-subtle bg-canvas p-6 md:p-10 space-y-6"
    >
      <div className="space-y-1.5">
        <label
          htmlFor="lookup-booking-code"
          className="block text-xs font-medium uppercase tracking-[0.14em] text-text-secondary"
        >
          Kode Booking *
        </label>
        <input
          id="lookup-booking-code"
          type="text"
          required
          value={bookingCode}
          onChange={(e) => setBookingCode(e.target.value.toUpperCase())}
          placeholder="Contoh: T28-4821"
          className="numeric-tabular w-full min-h-[48px] px-4 bg-elevated border border-border-subtle focus:border-border-strong text-base text-text-primary placeholder:text-text-muted uppercase transition-colors duration-200"
        />
        <p className="text-xs text-text-muted">
          Kode booking tampil tepat setelah Anda selesai memesan atau di pesan
          WhatsApp/Email.
        </p>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="lookup-contact"
          className="block text-xs font-medium uppercase tracking-[0.14em] text-text-secondary"
        >
          No. WhatsApp atau Email Pemesan *
        </label>
        <input
          id="lookup-contact"
          type="text"
          required
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          placeholder="08xxxxxxxxxx atau nama@email.com"
          className="w-full min-h-[48px] px-4 bg-elevated border border-border-subtle focus:border-border-strong text-base text-text-primary placeholder:text-text-muted transition-colors duration-200"
        />
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="border border-status-error bg-elevated p-4 text-xs md:text-sm text-text-primary leading-[1.55]"
        >
          {errorMessage}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={isLoading}
        className="btn-primary-action w-full"
      >
        {isLoading ? "Mencari Pesanan..." : "Buka Status & E-Tiket"}
      </button>
    </form>
  );
}
