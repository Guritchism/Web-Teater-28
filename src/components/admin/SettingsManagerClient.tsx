"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { AdminSettingsData } from "@/lib/queries/admin";
import { MAX_PUBLIC_ASSET_BYTES } from "@/lib/validations/admin";
import {
  compressImageIfNeeded,
  formatFileSizeMb,
} from "@/lib/utils/image-compress";
import { formatShortDateWib } from "@/lib/utils/format";

interface SettingsManagerClientProps {
  initialData: AdminSettingsData;
  currentUserId: string;
}

export function SettingsManagerClient({
  initialData,
  currentUserId,
}: SettingsManagerClientProps) {
  const router = useRouter();
  const { settings, staffUsers } = initialData;

  const [bankName, setBankName] = useState(settings.bank_name);
  const [accountNumber, setAccountNumber] = useState(settings.account_number);
  const [accountHolder, setAccountHolder] = useState(settings.account_holder);
  const [qrisImageUrl, setQrisImageUrl] = useState(settings.qris_image_url ?? "");

  const [joinCtaLabel, setJoinCtaLabel] = useState(settings.join_cta_label);
  const [joinCtaUrl, setJoinCtaUrl] = useState(settings.join_cta_url);
  const [joinCtaDescription, setJoinCtaDescription] = useState(
    settings.join_cta_description
  );

  const [driveRootFolderId, setDriveRootFolderId] = useState(
    settings.drive_root_folder_id ?? ""
  );
  const [youtubePlaylistText, setYoutubePlaylistText] = useState(
    settings.youtube_playlist_ids.join("\n")
  );

  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isUploadingQris, setIsUploadingQris] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  // Form Akun Gate Officer
  const [staffFullName, setStaffFullName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [isCreatingStaff, setIsCreatingStaff] = useState(false);
  const [deletingStaffId, setDeletingStaffId] = useState<string | null>(null);
  const [staffFeedback, setStaffFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const handleUploadQris = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingQris(true);
    setSettingsFeedback(null);
    try {
      const compressed = await compressImageIfNeeded(file, {
        maxBytes: MAX_PUBLIC_ASSET_BYTES,
        maxDimension: 1800,
      });
      const fd = new FormData();
      fd.append("folder", "qris");
      fd.append("file", compressed.file);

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
        setSettingsFeedback({
          type: "error",
          message: json.error ?? "Gagal mengunggah gambar QRIS.",
        });
      } else {
        setQrisImageUrl(json.url);
        const compressNote = compressed.compressed
          ? ` (otomatis dikompres ${formatFileSizeMb(compressed.originalSize)} → ${formatFileSizeMb(compressed.finalSize)})`
          : "";
        setSettingsFeedback({
          type: "success",
          message: `Gambar QRIS diunggah${compressNote}. Klik Simpan Pengaturan untuk menerapkannya.`,
        });
      }
    } catch (err) {
      setSettingsFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Koneksi terputus saat mengunggah gambar QRIS.",
      });
    } finally {
      setIsUploadingQris(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSavingSettings(true);
    setSettingsFeedback(null);

    const playlistIds = Array.from(
      new Set(
        youtubePlaylistText
          .split(/[\n,]+/)
          .map((item) => item.trim())
          .filter(Boolean)
      )
    );

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bank_name: bankName,
          account_number: accountNumber,
          account_holder: accountHolder,
          qris_image_url: qrisImageUrl || null,
          join_cta_label: joinCtaLabel,
          join_cta_url: joinCtaUrl,
          join_cta_description: joinCtaDescription,
          drive_root_folder_id: driveRootFolderId || null,
          youtube_playlist_ids: playlistIds,
        }),
      });

      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setSettingsFeedback({
          type: "error",
          message: json.error ?? "Gagal menyimpan pengaturan sistem.",
        });
      } else {
        setSettingsFeedback({
          type: "success",
          message: "Seluruh pengaturan sistem berhasil disimpan.",
        });
        router.refresh();
      }
    } catch {
      setSettingsFeedback({
        type: "error",
        message: "Koneksi terputus saat menyimpan pengaturan.",
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleCreateGateOfficer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsCreatingStaff(true);
    setStaffFeedback(null);

    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: staffFullName,
          email: staffEmail,
          password: staffPassword,
        }),
      });

      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setStaffFeedback({
          type: "error",
          message: json.error ?? "Gagal membuat akun petugas pintu.",
        });
      } else {
        setStaffFullName("");
        setStaffEmail("");
        setStaffPassword("");
        setStaffFeedback({
          type: "success",
          message: "Akun Petugas Pintu berhasil dibuat dan siap dipakai login untuk scan tiket.",
        });
        router.refresh();
      }
    } catch {
      setStaffFeedback({
        type: "error",
        message: "Koneksi terputus saat membuat akun petugas.",
      });
    } finally {
      setIsCreatingStaff(false);
    }
  };

  const handleDeleteStaff = async (id: string, name: string) => {
    if (!window.confirm(`Hapus akun petugas pintu "${name}"?`)) return;
    setDeletingStaffId(id);
    setStaffFeedback(null);

    try {
      const res = await fetch(`/api/admin/staff/${id}`, { method: "DELETE" });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setStaffFeedback({
          type: "error",
          message: json.error ?? "Gagal menghapus akun petugas.",
        });
      } else {
        setStaffFeedback({
          type: "success",
          message: `Akun petugas "${name}" telah dihapus.`,
        });
        router.refresh();
      }
    } finally {
      setDeletingStaffId(null);
    }
  };

  return (
    <div className="space-y-12">
      {/* BAGIAN 1: FORM PENGATURAN SISTEM */}
      <form
        onSubmit={handleSaveSettings}
        className="border border-border-subtle bg-surface-alt p-6 md:p-8 space-y-8"
      >
        <div className="border-b border-border-subtle pb-4 space-y-1">
          <h2 className="font-display font-medium text-2xl text-text-primary">
            Rekening Transfer &amp; QRIS Pembayaran
          </h2>
          <p className="text-xs text-text-secondary">
            Data ini langsung tampil di halaman pembayaran setelah penonton
            memesan tiket.
          </p>
        </div>

        {/* Rekening & QRIS */}
        <div className="space-y-5">

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Nama Bank / E-Wallet
              </label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Contoh: Bank BRI / BSI"
                className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Nomor Rekening
              </label>
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="Contoh: 010001023456508"
                className="numeric-tabular w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Atas Nama Pemilik Rekening *
              </label>
              <input
                type="text"
                required
                value={accountHolder}
                onChange={(e) => setAccountHolder(e.target.value)}
                className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            <div className="md:col-span-8 space-y-2">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Gambar QRIS Resmi (Opsional)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={isUploadingQris}
                  onChange={handleUploadQris}
                  className="block flex-1 text-xs text-text-secondary file:mr-3 file:min-h-[42px] file:px-3.5 file:border file:border-border-subtle file:bg-elevated file:text-xs file:uppercase file:tracking-[0.08em] file:text-text-primary hover:file:border-accent-red"
                />
                {qrisImageUrl ? (
                  <button
                    type="button"
                    onClick={() => setQrisImageUrl("")}
                    className="min-h-[42px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-status-error"
                  >
                    Hapus QRIS
                  </button>
                ) : null}
              </div>
              {isUploadingQris ? (
                <p className="text-xs text-accent-gold">Mengunggah gambar QRIS...</p>
              ) : null}
            </div>

            {qrisImageUrl ? (
              <div className="md:col-span-4">
                <div className="bg-white p-2 inline-block">
                  <Image
                    src={qrisImageUrl}
                    alt="Pratinjau QRIS"
                    width={140}
                    height={140}
                    className="w-32 h-auto object-contain"
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Blok Mari Bergabung! */}
        <div className="pt-6 border-t border-border-subtle space-y-5">
          <div className="space-y-1">
            <h3 className="font-display text-xl text-text-primary">
              Tautan Pendaftaran Anggota (&ldquo;Mari Bergabung&rdquo;)
            </h3>
            <p className="text-xs text-text-secondary">
              Mengatur tujuan tombol pendaftaran calon anggota baru (misal link
              WhatsApp Humas atau Google Form).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Teks Tombol *
              </label>
              <input
                type="text"
                required
                value={joinCtaLabel}
                onChange={(e) => setJoinCtaLabel(e.target.value)}
                placeholder="Mari Bergabung!"
                className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Link Tujuan Tombol *
              </label>
              <input
                type="text"
                required
                value={joinCtaUrl}
                onChange={(e) => setJoinCtaUrl(e.target.value)}
                placeholder="https://wa.me/6287775240918"
                className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
              Deskripsi Singkat Rekrutmen *
            </label>
            <textarea
              rows={3}
              required
              value={joinCtaDescription}
              onChange={(e) => setJoinCtaDescription(e.target.value)}
              className="w-full p-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
            />
          </div>
        </div>

        {/* Pengaturan Teknis Google Drive & YouTube (Dilipat agar Tidak Membingungkan) */}
        <details className="border border-border-subtle bg-canvas/60 p-4 sm:p-5">
          <summary className="cursor-pointer text-xs font-medium uppercase tracking-[0.1em] text-text-secondary select-none">
            Pengaturan Lanjutan: ID Folder Google Drive &amp; Playlist YouTube
          </summary>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-5">
            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                ID Folder Google Drive (Bank Naskah)
              </label>
              <input
                type="text"
                value={driveRootFolderId}
                onChange={(e) => setDriveRootFolderId(e.target.value)}
                placeholder="1AbCdEfGhIjKlMnOpQrStUvWxYz"
                className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
              />
              <p className="text-[11px] text-text-muted">
                Cukup ubah bila lokasi folder Bank Naskah di Google Drive
                berpindah.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                ID Playlist YouTube (1 per baris)
              </label>
              <textarea
                rows={3}
                value={youtubePlaylistText}
                onChange={(e) => setYoutubePlaylistText(e.target.value)}
                placeholder="PLxxxxxxxxxxxxxxxx"
                className="w-full p-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
              />
            </div>
          </div>
        </details>

        {settingsFeedback ? (
          <div
            role="status"
            className={`border p-4 text-sm ${
              settingsFeedback.type === "error"
                ? "border-status-error bg-elevated text-text-primary"
                : "border-status-valid bg-elevated text-text-primary"
            }`}
          >
            {settingsFeedback.message}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={isSavingSettings || isUploadingQris}
          className="btn-primary-action"
        >
          {isSavingSettings ? "Menyimpan..." : "Simpan Pengaturan"}
        </button>
      </form>

      {/* BAGIAN 2: AKUN PETUGAS PINTU */}
      <section className="border border-border-subtle bg-surface-alt p-6 md:p-8 space-y-8">
        <div className="border-b border-border-subtle pb-4 space-y-1">
          <h2 className="font-display font-medium text-2xl text-text-primary">
            Akun Admin &amp; Petugas Scan Pintu
          </h2>
          <p className="text-xs md:text-sm text-text-secondary leading-[1.6]">
            Akun <strong className="text-text-primary font-medium">Petugas Pintu</strong>{" "}
            hanya bisa membuka kamera scan tiket di pintu masuk, tidak bisa
            melihat keuangan, mengubah harga, atau menghapus acara.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Daftar Akun */}
          <div className="lg:col-span-7 divide-y divide-border-subtle border-y border-border-subtle">
            {staffUsers.map((user) => (
              <div
                key={user.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-medium text-text-primary">
                      {user.full_name}
                    </span>
                    <span
                      className={`px-2 py-0.5 border text-[10px] uppercase tracking-[0.08em] ${
                        user.role === "admin"
                          ? "border-accent-gold text-accent-gold"
                          : "border-border-subtle text-text-secondary"
                      }`}
                    >
                      {user.role === "admin" ? "Admin Utama" : "Petugas Pintu"}
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary">{user.email}</p>
                  <p className="numeric-tabular text-[11px] text-text-muted">
                    Ditambahkan: {formatShortDateWib(user.created_at)}
                  </p>
                </div>

                {user.role === "gate_officer" && user.id !== currentUserId ? (
                  <button
                    type="button"
                    disabled={deletingStaffId === user.id}
                    onClick={() => handleDeleteStaff(user.id, user.full_name)}
                    className="min-h-[38px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-status-error hover:border-status-error shrink-0"
                  >
                    {deletingStaffId === user.id ? "Menghapus..." : "Hapus Akun"}
                  </button>
                ) : null}
              </div>
            ))}
          </div>

          {/* Form Tambah Petugas Pintu */}
          <form
            onSubmit={handleCreateGateOfficer}
            className="lg:col-span-5 border border-border-subtle bg-canvas p-5 space-y-4"
          >
            <h3 className="text-sm font-medium uppercase tracking-[0.08em] text-text-primary">
              + Tambah Akun Petugas Pintu
            </h3>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Nama Lengkap *
              </label>
              <input
                type="text"
                required
                value={staffFullName}
                onChange={(e) => setStaffFullName(e.target.value)}
                placeholder="Nama petugas pintu"
                className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Email Login *
              </label>
              <input
                type="email"
                required
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="petugas@teater28.id"
                className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Kata Sandi (Min. 8 Karakter) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
              />
            </div>

            {staffFeedback ? (
              <div
                role="status"
                className={`border p-3 text-xs ${
                  staffFeedback.type === "error"
                    ? "border-status-error bg-elevated text-text-primary"
                    : "border-status-valid bg-elevated text-text-primary"
                }`}
              >
                {staffFeedback.message}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isCreatingStaff}
              className="btn-primary-action w-full"
            >
              {isCreatingStaff ? "Membuat Akun..." : "Buat Akun Petugas Pintu"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
