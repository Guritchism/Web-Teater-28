"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type {
  AdminInvitationRow,
  AdminInvitationsData,
} from "@/lib/queries/admin";
import { downloadETicketPng } from "@/lib/utils/eticket-canvas";
import { formatDateTimeWib } from "@/lib/utils/format";

interface InvitationsManagerClientProps {
  initialData: AdminInvitationsData;
}

export function InvitationsManagerClient({
  initialData,
}: InvitationsManagerClientProps) {
  const router = useRouter();
  const { invitations, sessionOptions } = initialData;

  const [sessionId, setSessionId] = useState(sessionOptions[0]?.session_id ?? "");
  const [holderName, setHolderName] = useState("");
  const [holderInstitution, setHolderInstitution] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<AdminInvitationRow | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsCreating(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          holder_name: holderName,
          holder_institution: holderInstitution,
        }),
      });

      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menerbitkan tiket undangan.",
        });
      } else {
        setHolderName("");
        setHolderInstitution("");
        setFeedback({
          type: "success",
          message: "Kartu e-tiket Tamu Undangan (Rp 0) berhasil diterbitkan.",
        });
        router.refresh();
      }
    } finally {
      setIsCreating(false);
    }
  };

  const handleDownloadPng = async (item: AdminInvitationRow) => {
    setBusyId(`png-${item.id}`);
    try {
      await downloadETicketPng({
        ticketCode: item.ticket_code,
        eventTitle: item.event_title,
        director: item.director,
        venue: item.venue,
        sessionName: item.session_name,
        sessionDateLabel: formatDateTimeWib(item.session_datetime),
        tierName: "Tamu Undangan (Rp 0)",
        holderName: item.holder_name,
        holderInstitution: item.holder_institution,
        sourceLabel: "TAMU UNDANGAN / VIP KEHORMATAN",
        qrDataUrl: item.qr_data_url,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: AdminInvitationRow) => {
    if (!window.confirm(`Hapus tiket undangan atas nama "${item.holder_name}"?`)) {
      return;
    }

    setBusyId(`del-${item.id}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/invitations/${item.id}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menghapus tiket undangan.",
        });
      } else {
        setFeedback({
          type: "success",
          message: `Undangan "${item.holder_name}" dihapus.`,
        });
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-10">
      {/* Form Generator Tamu Undangan */}
      <form
        onSubmit={handleCreate}
        className="border border-border-subtle bg-surface-alt p-6 md:p-8 space-y-6"
      >
        <div className="border-b border-border-subtle pb-4 space-y-1">
          <p className="text-xs uppercase tracking-[0.08em] text-accent-gold">
            Tiket Gratis Tamu Kehormatan (Rp 0)
          </p>
          <h2 className="font-display font-medium text-2xl text-text-primary">
            Buat Kartu Undangan Baru
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
              Sesi Pertunjukan *
            </label>
            <select
              required
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value)}
              className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle text-sm text-text-primary"
            >
              {sessionOptions.map((sess) => (
                <option key={sess.session_id} value={sess.session_id}>
                  {sess.event_title} · {sess.session_name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
              Nama Tamu Undangan *
            </label>
            <input
              type="text"
              required
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
              placeholder="Nama lengkap tamu undangan"
              className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle text-sm text-text-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
              Instansi / Jabatan *
            </label>
            <input
              type="text"
              required
              value={holderInstitution}
              onChange={(e) => setHolderInstitution(e.target.value)}
              placeholder="Pembina UKM / Delegasi Teater"
              className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle text-sm text-text-primary"
            />
          </div>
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

        <button
          type="submit"
          disabled={isCreating || !sessionId}
          className="btn-primary-action"
        >
          {isCreating ? "Menerbitkan..." : "+ Terbitkan E-Tiket Undangan"}
        </button>
      </form>

      {/* Daftar Tamu Undangan */}
      <div className="space-y-4">
        <p className="numeric-tabular text-sm text-text-secondary">
          Total Tamu Undangan Tercatat: {invitations.length}
        </p>

        {invitations.length === 0 ? (
          <div className="border border-border-subtle bg-surface-alt p-10 text-center text-sm text-text-secondary">
            Belum ada tiket tamu undangan yang diterbitkan.
          </div>
        ) : (
          <div className="divide-y divide-border-subtle border-y border-border-subtle">
            {invitations.map((item) => (
              <article
                key={item.id}
                className="py-5 px-4 bg-surface-alt/60 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="numeric-tabular text-sm font-medium text-accent-gold">
                      {item.ticket_code}
                    </span>
                    <span
                      className={`px-2 py-0.5 border text-[10px] uppercase tracking-[0.08em] ${
                        item.is_checked_in
                          ? "border-status-valid text-status-valid"
                          : "border-border-subtle text-text-muted"
                      }`}
                    >
                      {item.is_checked_in ? "Sudah Masuk" : "Belum Masuk"}
                    </span>
                  </div>

                  <h3 className="text-lg font-medium text-text-primary">
                    {item.holder_name}{" "}
                    <span className="text-sm font-normal text-text-secondary">
                      · {item.holder_institution}
                    </span>
                  </h3>

                  <p className="text-xs text-text-secondary">
                    {item.event_title} · {item.session_name} (
                    <span className="numeric-tabular">
                      {formatDateTimeWib(item.session_datetime)}
                    </span>
                    )
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === `png-${item.id}`}
                    onClick={() => handleDownloadPng(item)}
                    className="min-h-[38px] px-3.5 bg-accent-red border border-accent-red text-xs uppercase tracking-[0.08em] text-white hover:bg-accent-red-dark"
                  >
                    {busyId === `png-${item.id}` ? "Menyiapkan..." : "Unduh PNG"}
                  </button>

                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="min-h-[38px] px-3 border border-border-strong text-xs uppercase tracking-[0.08em] text-text-primary hover:text-accent-red"
                  >
                    Pratinjau QR
                  </button>

                  {!item.is_checked_in ? (
                    <button
                      type="button"
                      disabled={busyId === `del-${item.id}`}
                      onClick={() => handleDelete(item)}
                      className="min-h-[38px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-status-error"
                    >
                      Hapus
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Modal Pratinjau QR Undangan */}
      {previewItem ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-surface-alt/90"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-md bg-elevated border border-border-subtle p-6 text-center space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3 text-left">
              <div>
                <p className="text-[11px] uppercase tracking-[0.08em] text-accent-gold">
                  Tamu Undangan
                </p>
                <h3 className="font-display text-xl text-text-primary">
                  {previewItem.holder_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="min-h-[38px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary"
              >
                Tutup
              </button>
            </div>

            <div className="bg-white p-4 inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewItem.qr_data_url}
                alt={`QR Undangan ${previewItem.ticket_code}`}
                width={220}
                height={220}
                className="w-[220px] h-[220px] block"
              />
            </div>

            <div className="space-y-1">
              <p className="numeric-tabular text-2xl font-medium text-text-primary">
                {previewItem.ticket_code}
              </p>
              <p className="text-xs text-text-secondary">
                {previewItem.holder_institution}
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleDownloadPng(previewItem)}
              className="btn-primary-action w-full"
            >
              Unduh Kartu Undangan PNG
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
