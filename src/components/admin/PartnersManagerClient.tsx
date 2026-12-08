"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminPartnerRow, AdminPartnersData } from "@/lib/queries/admin";
import { downloadMasterQrPng } from "@/lib/utils/master-qr-canvas";
import { formatDateTimeWib, formatRupiah } from "@/lib/utils/format";
import { toWhatsappInternationalPhone } from "@/lib/validations/ticketing";
import type { PartnerPaymentStatus } from "@/types/database";

interface PartnersManagerClientProps {
  initialData: AdminPartnersData;
}

const PAYMENT_META: Record<
  PartnerPaymentStatus,
  { label: string; badgeClass: string }
> = {
  unpaid: {
    label: "Belum Bayar",
    badgeClass: "border-status-error text-status-error",
  },
  dp: {
    label: "Sudah DP",
    badgeClass: "border-status-warn text-status-warn",
  },
  paid: {
    label: "Lunas",
    badgeClass: "border-status-valid text-status-valid",
  },
};

function getPrimarySessionTier(
  sess: AdminPartnersData["sessionOptions"][number] | null
) {
  if (!sess) return null;
  return sess.tiers.find((t) => t.is_open) ?? sess.tiers[0] ?? null;
}

export function PartnersManagerClient({ initialData }: PartnersManagerClientProps) {
  const router = useRouter();
  const { partners, sessionOptions } = initialData;

  const defaultSession = sessionOptions[0] ?? null;
  const defaultTier = getPrimarySessionTier(defaultSession);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState(defaultSession?.session_id ?? "");
  const [tierId, setTierId] = useState(defaultTier?.id ?? "");
  const [schoolName, setSchoolName] = useState("");
  const [picName, setPicName] = useState("");
  const [picPhone, setPicPhone] = useState("");
  const [ticketQuantity, setTicketQuantity] = useState(50);
  const [agreedAmount, setAgreedAmount] = useState(0);
  const [paymentStatus, setPaymentStatus] = useState<PartnerPaymentStatus>("unpaid");
  const [notes, setNotes] = useState("");

  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const [qrPreviewPartner, setQrPreviewPartner] = useState<AdminPartnerRow | null>(
    null
  );
  const [logsModalPartner, setLogsModalPartner] = useState<AdminPartnerRow | null>(
    null
  );

  const selectedSession =
    sessionOptions.find((s) => s.session_id === sessionId) ?? null;

  const openCreate = () => {
    setEditingId(null);
    setSessionId(defaultSession?.session_id ?? "");
    setTierId(defaultTier?.id ?? "");
    setSchoolName("");
    setPicName("");
    setPicPhone("");
    setTicketQuantity(50);
    setAgreedAmount(0);
    setPaymentStatus("unpaid");
    setNotes("");
    setShowForm(true);
    setFeedback(null);
  };

  const openEdit = (partner: AdminPartnerRow) => {
    setEditingId(partner.id);
    setSessionId(partner.session_id);
    setTierId(partner.tier_id);
    setSchoolName(partner.school_or_partner_name);
    setPicName(partner.pic_name);
    setPicPhone(partner.pic_phone);
    setTicketQuantity(partner.ticket_quantity);
    setAgreedAmount(partner.agreed_amount);
    setPaymentStatus(partner.payment_status);
    setNotes(partner.notes ?? "");
    setShowForm(true);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);

    try {
      const isEdit = Boolean(editingId);
      const url = isEdit
        ? `/api/admin/partners/${editingId}`
        : "/api/admin/partners";
      const payload = isEdit
        ? {
            school_or_partner_name: schoolName,
            pic_name: picName,
            pic_phone: picPhone,
            ticket_quantity: ticketQuantity,
            agreed_amount: agreedAmount,
            payment_status: paymentStatus,
            notes: notes || null,
          }
        : {
            session_id: sessionId,
            tier_id: tierId,
            school_or_partner_name: schoolName,
            pic_name: picName,
            pic_phone: picPhone,
            ticket_quantity: ticketQuantity,
            agreed_amount: agreedAmount,
            payment_status: paymentStatus,
            notes: notes || null,
          };

      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menyimpan kerja sama sekolah.",
        });
      } else {
        setFeedback({
          type: "success",
          message: isEdit
            ? "Data kerja sama diperbarui."
            : "Kerja sama sekolah & Master QR berhasil dibuat.",
        });
        setShowForm(false);
        setEditingId(null);
        router.refresh();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (partner: AdminPartnerRow) => {
    if (
      !window.confirm(
        `Hapus kerja sama "${partner.school_or_partner_name}" (${partner.partner_code})?`
      )
    ) {
      return;
    }

    setBusyId(`del-${partner.id}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/partners/${partner.id}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menghapus data kerja sama.",
        });
      } else {
        setFeedback({
          type: "success",
          message: `Kerja sama "${partner.school_or_partner_name}" dihapus.`,
        });
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadMasterQr = async (partner: AdminPartnerRow) => {
    setBusyId(`qr-${partner.id}`);
    try {
      await downloadMasterQrPng({
        partnerCode: partner.partner_code,
        eventTitle: partner.event_title,
        venue: partner.venue,
        sessionName: partner.session_name,
        sessionDateLabel: formatDateTimeWib(partner.session_datetime),
        tierName: partner.tier_name,
        schoolOrPartnerName: partner.school_or_partner_name,
        picName: partner.pic_name,
        ticketQuantity: partner.ticket_quantity,
        paymentStatus: partner.payment_status,
        qrDataUrl: partner.qr_data_url,
      });
    } finally {
      setBusyId(null);
    }
  };

  const buildPicWaUrl = (partner: AdminPartnerRow): string => {
    const waPhone = toWhatsappInternationalPhone(partner.pic_phone);
    const text = encodeURIComponent(
      `Yth. ${partner.pic_name} (${partner.school_or_partner_name}), berikut rincian Master QR kolektif untuk pementasan "${partner.event_title}" (${partner.session_name}). Kode Master QR: ${partner.partner_code}, Kuota: ${partner.ticket_quantity} peserta. Kartu Master QR PNG akan kami kirimkan terpisah.`
    );
    return `https://wa.me/${waPhone}?text=${text}`;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="numeric-tabular text-sm text-text-secondary">
          Total Mitra Kerja Sama: {partners.length}
        </p>
        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : openCreate())}
          className={showForm ? "btn-editorial" : "btn-primary-action"}
        >
          {showForm ? "Tutup Form" : "+ Tambah Kerja Sama Sekolah"}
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

      {/* Form Tambah / Edit Partner */}
      {showForm ? (
        <form
          onSubmit={handleSubmit}
          className="border border-border-subtle bg-surface-alt p-6 md:p-8 space-y-6"
        >
          <h2 className="font-display font-medium text-2xl text-text-primary border-b border-border-subtle pb-4">
            {editingId
              ? "Revisi Kuota & Data Kerja Sama"
              : "Buat Alokasi Kolektif & Master QR Baru"}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {!editingId ? (
              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                  Pilih Jadwal Sesi Pertunjukan *
                </label>
                <select
                  required
                  value={sessionId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSessionId(nextId);
                    const sess =
                      sessionOptions.find((s) => s.session_id === nextId) ??
                      null;
                    setTierId(getPrimarySessionTier(sess)?.id ?? "");
                  }}
                  className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle text-sm text-text-primary"
                >
                  {sessionOptions.map((sess) => {
                    const tier = getPrimarySessionTier(sess);
                    return (
                      <option key={sess.session_id} value={sess.session_id}>
                        {sess.event_title} · {sess.session_name}
                        {tier
                          ? ` (Sisa ${tier.remaining_quota} kursi)`
                          : " (Belum ada kuota)"}
                      </option>
                    );
                  })}
                </select>
                {selectedSession && !getPrimarySessionTier(selectedSession) ? (
                  <p className="text-xs text-status-warn">
                    Sesi ini belum memiliki harga/kuota. Atur dulu di menu Acara
                    &amp; Jadwal.
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Nama Sekolah / Instansi Mitra *
              </label>
              <input
                type="text"
                required
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="Contoh: SMAN 1 Tasikmalaya"
                className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle text-sm text-text-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Nama PIC / Guru Pendamping *
              </label>
              <input
                type="text"
                required
                value={picName}
                onChange={(e) => setPicName(e.target.value)}
                placeholder="Nama guru atau koordinator"
                className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle text-sm text-text-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                No. WhatsApp PIC *
              </label>
              <input
                type="tel"
                required
                value={picPhone}
                onChange={(e) => setPicPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="numeric-tabular w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle text-sm text-text-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Kuota Kesepakatan (Siswa) *
              </label>
              <input
                type="number"
                min={1}
                required
                value={ticketQuantity}
                onChange={(e) => setTicketQuantity(Number(e.target.value) || 1)}
                className="numeric-tabular w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle text-sm text-text-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Nominal Kesepakatan (Rp) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={agreedAmount}
                onChange={(e) => setAgreedAmount(Number(e.target.value) || 0)}
                className="numeric-tabular w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle text-sm text-text-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                Status Pembayaran
              </label>
              <select
                value={paymentStatus}
                onChange={(e) =>
                  setPaymentStatus(e.target.value as PartnerPaymentStatus)
                }
                className="w-full min-h-[46px] px-3.5 bg-elevated border border-border-subtle text-sm text-text-primary"
              >
                <option value="unpaid">Belum Bayar</option>
                <option value="dp">Sudah DP (Uang Muka)</option>
                <option value="paid">Lunas</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
              Catatan Kerja Sama (Opsional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-3.5 bg-elevated border border-border-subtle text-sm text-text-primary"
            />
          </div>

          <div className="flex items-center gap-3">
            <button type="submit" disabled={isSaving} className="btn-primary-action">
              {isSaving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan Revisi"
                  : "Terbitkan Master QR"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn-editorial"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {/* Daftar Alokasi Sekolah */}
      {partners.length === 0 ? (
        <div className="border border-border-subtle bg-surface-alt p-10 text-center text-sm text-text-secondary">
          Belum ada kerja sama sekolah atau instansi mitra.
        </div>
      ) : (
        <div className="divide-y divide-border-subtle border-y border-border-subtle">
          {partners.map((partner) => (
            <article
              key={partner.id}
              className="py-6 px-4 bg-surface-alt/60 hover:bg-elevated/40 transition-colors space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="numeric-tabular text-sm font-medium text-accent-gold">
                      {partner.partner_code}
                    </span>
                    <span
                      className={`px-2 py-0.5 border text-[10px] uppercase tracking-[0.08em] ${PAYMENT_META[partner.payment_status].badgeClass}`}
                    >
                      {PAYMENT_META[partner.payment_status].label}
                    </span>
                  </div>

                  <h3 className="font-display font-medium text-2xl text-text-primary">
                    {partner.school_or_partner_name}
                  </h3>

                  <p className="text-xs md:text-sm text-text-secondary">
                    PIC: <span className="text-text-primary">{partner.pic_name}</span> ·{" "}
                    <span className="numeric-tabular">{partner.pic_phone}</span>
                  </p>

                  <p className="text-xs text-text-secondary">
                    {partner.event_title} · {partner.session_name}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-5 text-left lg:text-right shrink-0">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.08em] text-text-muted">
                      Kuota
                    </p>
                    <p className="numeric-tabular text-xl font-medium text-text-primary">
                      {partner.ticket_quantity}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.08em] text-text-muted">
                      Masuk Gate
                    </p>
                    <p className="numeric-tabular text-xl font-medium text-accent-gold">
                      {partner.checked_in_count}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.08em] text-text-muted">
                      Kesepakatan
                    </p>
                    <p className="numeric-tabular text-base font-medium text-text-primary">
                      {formatRupiah(partner.agreed_amount)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-border-subtle">
                <button
                  type="button"
                  disabled={busyId === `qr-${partner.id}`}
                  onClick={() => handleDownloadMasterQr(partner)}
                  className="min-h-[38px] px-3.5 bg-accent-red border border-accent-red text-xs uppercase tracking-[0.08em] text-white hover:bg-accent-red-dark"
                >
                  {busyId === `qr-${partner.id}`
                    ? "Menyiapkan PNG..."
                    : "Unduh Master QR (PNG)"}
                </button>

                <button
                  type="button"
                  onClick={() => setQrPreviewPartner(partner)}
                  className="min-h-[38px] px-3 border border-border-strong text-xs uppercase tracking-[0.08em] text-text-primary hover:text-accent-red hover:border-accent-red"
                >
                  Pratinjau QR
                </button>

                <a
                  href={buildPicWaUrl(partner)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3 inline-flex items-center border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-accent-red"
                >
                  Kirim ke WA PIC ↗
                </a>

                <button
                  type="button"
                  onClick={() => setLogsModalPartner(partner)}
                  className="min-h-[38px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-text-primary"
                >
                  Log Masuk (<span className="numeric-tabular">{partner.logs.length}</span>)
                </button>

                <button
                  type="button"
                  onClick={() => openEdit(partner)}
                  className="min-h-[38px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-text-primary"
                >
                  Revisi / Edit
                </button>

                {partner.checked_in_count === 0 ? (
                  <button
                    type="button"
                    disabled={busyId === `del-${partner.id}`}
                    onClick={() => handleDelete(partner)}
                    className="min-h-[38px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-status-error ml-auto"
                  >
                    Hapus
                  </button>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* MODAL PRATINJAU MASTER QR */}
      {qrPreviewPartner ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-surface-alt/90"
          onClick={() => setQrPreviewPartner(null)}
        >
          <div
            className="w-full max-w-md bg-elevated border border-border-subtle p-6 text-center space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3 text-left">
              <div>
                <p className="text-[11px] uppercase tracking-[0.08em] text-accent-gold">
                  Master QR Kolektif
                </p>
                <h3 className="font-display text-xl text-text-primary">
                  {qrPreviewPartner.school_or_partner_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQrPreviewPartner(null)}
                className="min-h-[38px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary"
              >
                Tutup
              </button>
            </div>

            <div className="bg-white p-4 inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrPreviewPartner.qr_data_url}
                alt={`Master QR ${qrPreviewPartner.partner_code}`}
                width={220}
                height={220}
                className="w-[220px] h-[220px] block"
              />
            </div>

            <div className="space-y-1">
              <p className="numeric-tabular text-2xl font-medium text-text-primary">
                {qrPreviewPartner.partner_code}
              </p>
              <p className="numeric-tabular text-xs text-text-secondary">
                Kuota: {qrPreviewPartner.ticket_quantity} peserta · Masuk:{" "}
                {qrPreviewPartner.checked_in_count}
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleDownloadMasterQr(qrPreviewPartner)}
              className="btn-primary-action w-full"
            >
              Unduh Kartu Master QR (PNG)
            </button>
          </div>
        </div>
      ) : null}

      {/* MODAL LOG GELOMBANG MASUK */}
      {logsModalPartner ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-surface-alt/90"
          onClick={() => setLogsModalPartner(null)}
        >
          <div
            className="w-full max-w-lg bg-elevated border border-border-subtle p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <div>
                <p className="numeric-tabular text-xs text-accent-gold">
                  {logsModalPartner.partner_code}
                </p>
                <h3 className="font-display text-xl text-text-primary">
                  Riwayat Gelombang Masuk
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLogsModalPartner(null)}
                className="min-h-[38px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary"
              >
                Tutup
              </button>
            </div>

            {logsModalPartner.logs.length === 0 ? (
              <p className="text-sm text-text-secondary py-4">
                Belum ada peserta dari alokasi ini yang dipindai di pintu masuk.
              </p>
            ) : (
              <ul className="divide-y divide-border-subtle border-y border-border-subtle max-h-80 overflow-y-auto">
                {logsModalPartner.logs.map((log, idx) => (
                  <li
                    key={log.id}
                    className="py-3 flex items-center justify-between gap-4 text-sm"
                  >
                    <span className="numeric-tabular text-text-secondary">
                      Gelombang #{logsModalPartner.logs.length - idx} ·{" "}
                      {formatDateTimeWib(log.checked_in_at)}
                    </span>
                    <span className="numeric-tabular font-medium text-status-valid">
                      +{log.quantity_entered} orang
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
