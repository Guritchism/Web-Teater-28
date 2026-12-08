/**
 * Service Email Modular (Server-Only).
 * Default memakai `nodemailer` via SMTP (`ukmteater28@unsil.ac.id`),
 * dan dirancang agar mudah diganti penyedia lewat `.env` tanpa mengubah logika bisnis.
 */
import nodemailer from "nodemailer";
import { formatDateTimeWib, formatRupiah } from "@/lib/utils/format";

export interface BookingPaidEmailTicket {
  ticket_code: string;
  holder_name: string;
}

export interface BookingPaidEmailPayload {
  to: string;
  customerName: string;
  bookingCode: string;
  accessToken: string;
  eventTitle: string;
  venue: string;
  sessionName: string;
  sessionDatetime: string;
  tierName: string;
  totalAmount: number;
  tickets: BookingPaidEmailTicket[];
}

export type EmailDispatchStatus = "sent" | "skipped_unconfigured" | "failed";

export interface EmailDispatchResult {
  status: EmailDispatchStatus;
  message: string;
  messageId?: string;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim() ?? "";
  const portRaw = process.env.SMTP_PORT?.trim() ?? "465";
  const secureRaw = process.env.SMTP_SECURE?.trim() ?? "";
  const user = process.env.SMTP_USER?.trim() ?? "";
  const pass = process.env.SMTP_PASS?.trim() ?? "";
  const from =
    process.env.EMAIL_FROM?.trim() ||
    process.env.SMTP_FROM?.trim() ||
    '"UKM Teater 28 Unsil" <ukmteater28@unsil.ac.id>';

  const port = Number(portRaw) || 465;
  const secure = secureRaw ? secureRaw === "true" : port === 465;

  const isConfigured = Boolean(
    host &&
      user &&
      pass &&
      pass !== "your-smtp-app-password" &&
      !pass.startsWith("your-")
  );

  return { isConfigured, host, port, secure, user, pass, from };
}

function buildBookingPaidHtml(
  payload: BookingPaidEmailPayload,
  bookingUrl: string
): string {
  const ticketRows = payload.tickets
    .map(
      (t, idx) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #20252B;color:#A6A8AB;font-size:13px;">${idx + 1}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #20252B;color:#F5F3EE;font-size:14px;font-weight:600;letter-spacing:0.04em;">${escapeHtml(t.ticket_code)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #20252B;color:#F5F3EE;font-size:14px;">${escapeHtml(t.holder_name)}</td>
      </tr>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>E-Tiket UKM Teater 28 · ${escapeHtml(payload.bookingCode)}</title>
</head>
<body style="margin:0;padding:24px;background-color:#000000;color:#F5F3EE;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background-color:#02070E;border:1px solid #20252B;">
    <tr>
      <td style="height:6px;background-color:#FF1B12;font-size:0;line-height:0;">&nbsp;</td>
    </tr>
    <tr>
      <td style="padding:32px 28px;">
        <p style="margin:0 0 8px 0;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#E5A93B;">
          E-Tiket Resmi · Pembayaran Lunas
        </p>
        <h1 style="margin:0 0 16px 0;font-size:26px;line-height:1.2;font-weight:600;color:#F5F3EE;">
          ${escapeHtml(payload.eventTitle)}
        </h1>
        <p style="margin:0 0 24px 0;font-size:14px;line-height:1.65;color:#A6A8AB;">
          Halo <strong style="color:#F5F3EE;">${escapeHtml(payload.customerName)}</strong>, pembayaran Anda untuk kode booking <strong style="color:#F5F3EE;">${escapeHtml(payload.bookingCode)}</strong> telah diverifikasi lunas. Berikut ringkasan e-tiket Anda:
        </p>

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:24px;border-top:1px solid #20252B;border-bottom:1px solid #20252B;">
          <tr>
            <td style="padding:10px 0;color:#A6A8AB;font-size:13px;">Sesi Pertunjukan</td>
            <td style="padding:10px 0;color:#F5F3EE;font-size:13px;text-align:right;font-weight:600;">${escapeHtml(payload.sessionName)}</td>
          </tr>
          <tr>
            <td style="padding:10px 0;border-top:1px solid #20252B;color:#A6A8AB;font-size:13px;">Waktu</td>
            <td style="padding:10px 0;border-top:1px solid #20252B;color:#F5F3EE;font-size:13px;text-align:right;">${escapeHtml(formatDateTimeWib(payload.sessionDatetime))}</td>
          </tr>
          <tr>
            <td style="padding:10px 0;border-top:1px solid #20252B;color:#A6A8AB;font-size:13px;">Lokasi / Venue</td>
            <td style="padding:10px 0;border-top:1px solid #20252B;color:#F5F3EE;font-size:13px;text-align:right;">${escapeHtml(payload.venue || "Gedung Kesenian")}</td>
          </tr>
          <tr>
            <td style="padding:10px 0;border-top:1px solid #20252B;color:#A6A8AB;font-size:13px;">Kategori &amp; Total Bayar</td>
            <td style="padding:10px 0;border-top:1px solid #20252B;color:#F5F3EE;font-size:13px;text-align:right;">${escapeHtml(payload.tierName)} · ${escapeHtml(formatRupiah(payload.totalAmount))}</td>
          </tr>
        </table>

        <p style="margin:0 0 10px 0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#A6A8AB;">
          Daftar Kode Tiket (${payload.tickets.length})
        </p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:28px;background-color:#141414;border:1px solid #20252B;">
          <thead>
            <tr>
              <th align="left" style="padding:10px 12px;border-bottom:1px solid #20252B;color:#A6A8AB;font-size:11px;text-transform:uppercase;">No</th>
              <th align="left" style="padding:10px 12px;border-bottom:1px solid #20252B;color:#A6A8AB;font-size:11px;text-transform:uppercase;">Kode Tiket</th>
              <th align="left" style="padding:10px 12px;border-bottom:1px solid #20252B;color:#A6A8AB;font-size:11px;text-transform:uppercase;">Pemegang</th>
            </tr>
          </thead>
          <tbody>
            ${ticketRows}
          </tbody>
        </table>

        <table role="presentation" cellspacing="0" cellpadding="0" style="margin-bottom:24px;">
          <tr>
            <td style="background-color:#FF1B12;">
              <a href="${escapeHtml(bookingUrl)}" style="display:inline-block;padding:14px 24px;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;letter-spacing:0.02em;">
                Buka &amp; Unduh Kartu E-Tiket PNG
              </a>
            </td>
          </tr>
        </table>

        <p style="margin:0 0 8px 0;font-size:12px;line-height:1.6;color:#A6A8AB;">
          Atau salin tautan pribadi Anda: <a href="${escapeHtml(bookingUrl)}" style="color:#F5F3EE;">${escapeHtml(bookingUrl)}</a>
        </p>
        <p style="margin:16px 0 0 0;padding-top:16px;border-top:1px solid #20252B;font-size:12px;line-height:1.6;color:#4B4E5A;">
          UKM Teater 28 Universitas Siliwangi · VIVA TEATER, VIVA AKTOR!<br />
          Gd. Mandala Lantai 2 PKM Universitas Siliwangi, Tasikmalaya · Humas 087775240918
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Mengirim email konfirmasi lunas + tautan unduh E-Tiket PNG.
 * Aman bila kredensial SMTP belum dikonfigurasi saat dev lokal (`skipped_unconfigured`)
 * atau gagal jaringan (`failed`) tanpa membatalkan status `PAID`.
 */
export async function sendBookingPaidEmail(
  payload: BookingPaidEmailPayload
): Promise<EmailDispatchResult> {
  const smtp = getSmtpConfig();
  if (!smtp.isConfigured) {
    return {
      status: "skipped_unconfigured",
      message:
        "Kredensial SMTP belum dikonfigurasi di .env.local; email otomatis dilewati.",
    };
  }

  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000"
  ).replace(/\/$/, "");
  const bookingUrl = `${siteUrl}/booking/${payload.accessToken}`;

  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: {
        user: smtp.user,
        pass: smtp.pass,
      },
    });

    const ticketListText = payload.tickets
      .map((t, idx) => `${idx + 1}. ${t.ticket_code} (${t.holder_name})`)
      .join("\n");

    const info = await transporter.sendMail({
      from: smtp.from,
      to: payload.to,
      subject: `E-Tiket Resmi UKM Teater 28 · ${payload.bookingCode} (${payload.eventTitle})`,
      text: [
        `Halo ${payload.customerName},`,
        "",
        `Pembayaran Anda untuk ${payload.eventTitle} (${payload.bookingCode}) telah diverifikasi LUNAS.`,
        `Sesi: ${payload.sessionName} (${formatDateTimeWib(payload.sessionDatetime)})`,
        `Venue: ${payload.venue || "-"}`,
        `Kategori: ${payload.tierName} · Total: ${formatRupiah(payload.totalAmount)}`,
        "",
        "Daftar Kode Tiket:",
        ticketListText,
        "",
        `Buka & unduh kartu E-Tiket PNG (QR Code) di: ${bookingUrl}`,
        "",
        "UKM Teater 28 Universitas Siliwangi",
      ].join("\n"),
      html: buildBookingPaidHtml(payload, bookingUrl),
    });

    return {
      status: "sent",
      message: `Email e-tiket terkirim ke ${payload.to}.`,
      messageId: info.messageId,
    };
  } catch (err) {
    const detail =
      err instanceof Error ? err.message : "Kesalahan koneksi SMTP.";
    return {
      status: "failed",
      message: `Pesanan lunas, tetapi gagal mengirim email (${detail}).`,
    };
  }
}
