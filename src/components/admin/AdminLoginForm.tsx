"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface LoginApiResponse {
  ok: boolean;
  error?: string;
  redirect_url?: string;
}

export function AdminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const json = (await response.json()) as LoginApiResponse;
      if (!response.ok || !json.ok || !json.redirect_url) {
        setErrorMessage(json.error ?? "Email atau kata sandi tidak valid.");
        setIsLoading(false);
        return;
      }

      router.push(json.redirect_url);
      router.refresh();
    } catch {
      setErrorMessage("Gagal terhubung ke server autentikasi.");
      setIsLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="border border-border-subtle bg-surface-alt p-6 md:p-8 space-y-6"
    >
      <div className="space-y-1.5">
        <label
          htmlFor="admin-login-email"
          className="block text-xs uppercase tracking-[0.08em] text-text-secondary"
        >
          Email Pengurus / Petugas Pintu
        </label>
        <input
          id="admin-login-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="pengurus@teater28.id"
          className="w-full min-h-[48px] px-4 bg-elevated border border-border-subtle focus:border-border-strong text-sm md:text-base text-text-primary placeholder:text-text-muted"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="admin-login-password"
          className="block text-xs uppercase tracking-[0.08em] text-text-secondary"
        >
          Kata Sandi
        </label>
        <input
          id="admin-login-password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          className="w-full min-h-[48px] px-4 bg-elevated border border-border-subtle focus:border-border-strong text-sm md:text-base text-text-primary placeholder:text-text-muted"
        />
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="border border-status-error bg-elevated p-3.5 text-xs md:text-sm text-text-primary"
        >
          {errorMessage}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={isLoading}
        className="btn-primary-action w-full"
      >
        {isLoading ? "Memverifikasi Akun..." : "Masuk ke Panel"}
      </button>
    </form>
  );
}
