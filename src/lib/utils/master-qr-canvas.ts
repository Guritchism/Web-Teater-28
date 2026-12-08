/**
 * HTML5 Canvas Murni untuk merender & mengunduh Kartu Master QR Kolektif Sekolah PNG.
 * Mengikuti desain Quiet Dark Stagecraft (#02070E, aksen #E5A93B, sudut tajam 0px,
 * dan kotak QR putih solid #FFFFFF dengan quiet-zone lega).
 */

export interface MasterQrCanvasPayload {
  partnerCode: string;
  eventTitle: string;
  venue: string;
  sessionName: string;
  sessionDateLabel: string;
  tierName: string;
  schoolOrPartnerName: string;
  picName: string;
  ticketQuantity: number;
  paymentStatus: "unpaid" | "dp" | "paid";
  qrDataUrl: string;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  return lines;
}

export async function renderMasterQrToCanvas(
  payload: MasterQrCanvasPayload
): Promise<HTMLCanvasElement> {
  const width = 900;
  const height = 1360;
  const padX = 64;
  const contentW = width - padX * 2;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context tidak tersedia.");
  }

  // Latar utama #02070E & border tajam #20252B
  ctx.fillStyle = "#02070E";
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "#20252B";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  // Garis aksen atas emas #E5A93B (penanda jalur kolektif sekolah)
  ctx.fillStyle = "#E5A93B";
  ctx.fillRect(0, 0, width, 10);

  // Header Logo & Label
  const logoImg = await loadImage("/images/logo-teater28.png");
  if (logoImg && logoImg.naturalWidth > 0) {
    const logoH = 54;
    const logoW = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * logoH);
    ctx.drawImage(logoImg, padX, 52, logoW, logoH);
  } else {
    ctx.fillStyle = "#F5F3EE";
    ctx.font = '600 24px Georgia, "Times New Roman", serif';
    ctx.fillText("UKM TEATER 28", padX, 86);
  }

  ctx.textAlign = "right";
  ctx.fillStyle = "#E5A93B";
  ctx.font = '600 18px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText("MASTER QR KOLEKTIF SEKOLAH / MITRA", width - padX, 74);

  ctx.fillStyle = "#A6A8AB";
  ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(`STATUS BAYAR: ${payload.paymentStatus.toUpperCase()}`, width - padX, 100);
  ctx.textAlign = "left";

  ctx.strokeStyle = "#20252B";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, 134);
  ctx.lineTo(width - padX, 134);
  ctx.stroke();

  // Judul Lakon & Nama Sekolah
  ctx.fillStyle = "#A6A8AB";
  ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText("APRESIASI PEMENTASAN", padX, 178);

  ctx.fillStyle = "#F5F3EE";
  ctx.font = '600 44px Georgia, "Times New Roman", serif';
  const titleLines = wrapTextLines(ctx, payload.eventTitle, contentW, 2);
  let y = 232;
  for (const line of titleLines) {
    ctx.fillText(line, padX, y);
    y += 52;
  }

  // Banner Kuota Kolektif
  const quotaBoxY = Math.max(y + 12, 344);
  ctx.fillStyle = "#141414";
  ctx.fillRect(padX, quotaBoxY, contentW, 74);
  ctx.strokeStyle = "#20252B";
  ctx.strokeRect(padX, quotaBoxY, contentW, 74);

  ctx.fillStyle = "#E5A93B";
  ctx.font = '700 26px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(
    `KUOTA ROMBONGAN: ${payload.ticketQuantity} PESERTA`,
    padX + 24,
    quotaBoxY + 46
  );

  // Detail Sekolah, PIC, Sesi, Kategori
  const infoY = quotaBoxY + 114;
  const drawField = (
    label: string,
    value: string,
    x: number,
    fy: number,
    maxW: number
  ) => {
    ctx.fillStyle = "#4B4E5A";
    ctx.font = '600 15px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(label.toUpperCase(), x, fy);

    ctx.fillStyle = "#F5F3EE";
    ctx.font = '500 23px system-ui, -apple-system, "Segoe UI", sans-serif';
    const valLines = wrapTextLines(ctx, value || "-", maxW, 2);
    let lineY = fy + 30;
    for (const line of valLines) {
      ctx.fillText(line, x, lineY);
      lineY += 28;
    }
  };

  drawField("Sekolah / Instansi Mitra", payload.schoolOrPartnerName, padX, infoY, 370);
  drawField("Guru / PIC Pendamping", payload.picName, padX + 400, infoY, 370);

  drawField("Sesi & Kategori", `${payload.sessionName} · ${payload.tierName}`, padX, infoY + 94, 370);
  drawField("Waktu & Venue", `${payload.sessionDateLabel} · ${payload.venue || "-"}`, padX + 400, infoY + 94, 370);

  // Garis Sobekan
  const tearY = 720;
  ctx.save();
  ctx.strokeStyle = "#20252B";
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(0, tearY);
  ctx.lineTo(width, tearY);
  ctx.stroke();
  ctx.restore();

  // Kotak QR Putih Solid (#FFFFFF)
  const qrBoxSize = 420;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = 772;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);

  const qrImg = await loadImage(payload.qrDataUrl);
  if (qrImg) {
    const innerPad = 24;
    ctx.drawImage(
      qrImg,
      qrBoxX + innerPad,
      qrBoxY + innerPad,
      qrBoxSize - innerPad * 2,
      qrBoxSize - innerPad * 2
    );
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#A6A8AB";
  ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(
    "KODE MASTER QR KOLEKTIF (SATU KODE UNTUK SELURUH KUOTA)",
    width / 2,
    1236
  );

  ctx.fillStyle = "#F5F3EE";
  ctx.font = '700 36px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(payload.partnerCode, width / 2, 1284);

  ctx.fillStyle = "#4B4E5A";
  ctx.font = '400 15px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(
    "UKM Teater 28 Universitas Siliwangi · Tunjukkan saat rombongan atau siswa tiba",
    width / 2,
    1324
  );
  ctx.textAlign = "left";

  return canvas;
}

export async function downloadMasterQrPng(
  payload: MasterQrCanvasPayload
): Promise<void> {
  const canvas = await renderMasterQrToCanvas(payload);
  const safeCode = payload.partnerCode.replace(/[^A-Za-z0-9-_]/g, "");
  const fileName = `Master-QR-${safeCode || "Kolektif"}.png`;

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((result) => resolve(result), "image/png")
  );

  if (blob) {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    return;
  }

  const dataUrl = canvas.toDataURL("image/png");
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
