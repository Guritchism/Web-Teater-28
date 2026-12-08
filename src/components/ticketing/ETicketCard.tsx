"use client";

import { useState } from "react";
import Image from "next/image";
import type { PublicTicketItem } from "@/lib/queries/ticketing";
import { ORGANIZATION_IDENTITY } from "@/data/organization";
import {
  downloadETicketPng,
  type ETicketCanvasPayload,
} from "@/lib/utils/eticket-canvas";
import { formatDateTimeWib } from "@/lib/utils/format";

interface ETicketCardProps {
  ticket: PublicTicketItem;
  eventTitle: string;
  director: string;
  venue: string;
  sessionName: string;
  sessionDatetime: string;
  tierName: string;
  qrDataUrl: string;
}

const SOURCE_LABELS: Record<PublicTicketItem["source_type"], string> = {
  public: "Tiket Publik",
  ots: "Tiket OTS",
  invitation: "Tamu Undangan",
};

export function buildTicketCanvasPayload(
  props: ETicketCardProps
): ETicketCanvasPayload {
  return {
    ticketCode: props.ticket.ticket_code,
    eventTitle: props.eventTitle,
    director: props.director,
    venue: props.venue,
    sessionName: props.sessionName,
    sessionDateLabel: formatDateTimeWib(props.sessionDatetime),
    tierName: props.tierName,
    holderName: props.ticket.holder_name,
    holderInstitution: props.ticket.holder_institution,
    sourceLabel: SOURCE_LABELS[props.ticket.source_type] ?? "E-Tiket Resmi",
    qrDataUrl: props.qrDataUrl,
  };
}

export function ETicketCard(props: ETicketCardProps) {
  const {
    ticket,
    eventTitle,
    venue,
    sessionName,
    sessionDatetime,
    tierName,
    qrDataUrl,
  } = props;
  const [isExporting, setIsExporting] = useState(false);

  const handleDownload = async () => {
    setIsExporting(true);
    try {
      await downloadETicketPng(buildTicketCanvasPayload(props));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <article className="bg-canvas border border-border-subtle flex flex-col">
      {/* Garis aksen atas Velvet Red (#BA160C) */}
      <div className="h-1 bg-accent-red w-full" />

      {/* Bagian Atas Sobekan Tiket */}
      <div className="p-6 md:p-7 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-border-subtle pb-4">
          <Image
            src={ORGANIZATION_IDENTITY.logoPath}
            alt="UKM Teater 28"
            width={34}
            height={34}
            className="size-[36px] object-contain"
          />
          <div className="text-right space-y-0.5">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-accent-gold">
              {SOURCE_LABELS[ticket.source_type]}
            </p>
            <p className="text-[11px] uppercase tracking-[0.12em] text-text-muted">
              Free Seating
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
            Pementasan
          </p>
          <h3 className="font-display font-medium text-2xl md:text-[28px] leading-[1.12] text-text-primary">
            {eventTitle}
          </h3>
        </div>

        <dl className="grid grid-cols-2 gap-x-5 gap-y-4 text-sm">
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
              Sesi
            </dt>
            <dd className="mt-1 text-text-primary font-medium">{sessionName}</dd>
          </div>

          <div>
            <dt className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
              Kategori
            </dt>
            <dd className="mt-1 text-text-primary font-medium">{tierName}</dd>
          </div>

          <div className="col-span-2">
            <dt className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
              Waktu &amp; Lokasi
            </dt>
            <dd className="mt-1 text-text-secondary">
              <span className="numeric-tabular">
                {formatDateTimeWib(sessionDatetime)}
              </span>
              {venue ? ` · ${venue}` : ""}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
              Pemegang Tiket
            </dt>
            <dd className="mt-1 text-text-primary font-medium break-words">
              {ticket.holder_name}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
              Instansi
            </dt>
            <dd className="mt-1 text-text-secondary break-words">
              {ticket.holder_institution || "-"}
            </dd>
          </div>
        </dl>
      </div>

      {/* Garis Sobekan Putus-Putus */}
      <div className="border-t border-dashed border-border-subtle" />

      {/* Area QR Code Berlatar #FFFFFF Solid + Quiet-Zone Lega */}
      <div className="p-6 md:p-7 flex flex-col items-center text-center gap-4 bg-surface-alt">
        <div className="bg-white p-4 inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrDataUrl}
            alt={`QR Code tiket ${ticket.ticket_code}`}
            width={200}
            height={200}
            className="w-[184px] h-[184px] md:w-[200px] md:h-[200px] block"
          />
        </div>

        <div className="space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
            Kode Tiket Resmi
          </p>
          <p className="numeric-tabular text-xl md:text-2xl font-medium tracking-[0.04em] text-text-primary">
            {ticket.ticket_code}
          </p>
        </div>

        {ticket.is_checked_in ? (
          <p className="numeric-tabular text-xs font-medium uppercase tracking-[0.12em] text-status-valid border border-status-valid px-3 py-1.5">
            Sudah Check-In
            {ticket.checked_in_at
              ? ` · ${formatDateTimeWib(ticket.checked_in_at)}`
              : ""}
          </p>
        ) : (
          <p className="text-xs text-text-secondary">
            Tunjukkan QR Code ini kepada petugas pintu saat memasuki gedung.
          </p>
        )}

        <button
          type="button"
          onClick={handleDownload}
          disabled={isExporting}
          className="btn-primary-action w-full mt-2"
        >
          {isExporting ? "Menyiapkan PNG..." : "Unduh PNG"}
        </button>
      </div>
    </article>
  );
}
