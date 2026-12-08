/**
 * HTML5 Canvas Murni untuk merender & mengunduh Kartu E-Tiket PNG resolusi tinggi.
 * Desain mengikuti estetika Quiet Dark Stagecraft (#02070E, sudut tajam 0px,
 * garis aksen #FF1B12, dan kotak QR berlatar #FFFFFF solid + quiet-zone lega).
 */

export interface ETicketCanvasPayload {
  ticketCode: string;
  eventTitle: string;
  director: string;
  venue: string;
  sessionName: string;
  sessionDateLabel: string;
  tierName: string;
  holderName: string;
  holderInstitution: string;
  sourceLabel: string;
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

export async function renderETicketToCanvas(
  payload: ETicketCanvasPayload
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

  // Garis aksen atas #FF1B12
  ctx.fillStyle = "#FF1B12";
  ctx.fillRect(0, 0, width, 10);

  // Header: Logo UKM Teater 28 & Label E-Tiket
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
  ctx.fillText(payload.sourceLabel.toUpperCase(), width - padX, 74);

  ctx.fillStyle = "#A6A8AB";
  ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText("FREE SEATING", width - padX, 100);
  ctx.textAlign = "left";

  // Garis pembatas header
  ctx.strokeStyle = "#20252B";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, 134);
  ctx.lineTo(width - padX, 134);
  ctx.stroke();

  // Judul Lakon
  ctx.fillStyle = "#A6A8AB";
  ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText("PEMENTASAN", padX, 178);

  ctx.fillStyle = "#F5F3EE";
  ctx.font = '600 48px Georgia, "Times New Roman", serif';
  const titleLines = wrapTextLines(ctx, payload.eventTitle, contentW, 2);
  let y = 236;
  for (const line of titleLines) {
    ctx.fillText(line, padX, y);
    y += 56;
  }

  if (payload.director) {
    ctx.fillStyle = "#A6A8AB";
    ctx.font = '400 20px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(`Sutradara: ${payload.director}`, padX, y + 4);
    y += 38;
  }

  // Grid Detail Sesi, Kategori, Venue, Pemegang Tiket
  const infoStartY = Math.max(y + 24, 384);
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
    ctx.font = '500 24px system-ui, -apple-system, "Segoe UI", sans-serif';
    const valLines = wrapTextLines(ctx, value || "-", maxW, 2);
    let lineY = fy + 32;
    for (const line of valLines) {
      ctx.fillText(line, x, lineY);
      lineY += 30;
    }
  };

  drawField("Sesi Pertunjukan", payload.sessionName, padX, infoStartY, 370);
  drawField("Kategori Tiket", payload.tierName, padX + 400, infoStartY, 370);

  drawField("Waktu", payload.sessionDateLabel, padX, infoStartY + 96, 370);
  drawField("Lokasi / Venue", payload.venue || "Gedung Kesenian", padX + 400, infoStartY + 96, 370);

  drawField("Nama Pemegang Tiket", payload.holderName, padX, infoStartY + 194, 370);
  drawField(
    "Asal Instansi / Kampus",
    payload.holderInstitution || "-",
    padX + 400,
    infoStartY + 194,
    370
  );

  // Garis Sobekan Putus-Putus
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

  // Kotak QR Putih Solid (#FFFFFF) dengan Quiet-Zone Lega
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

  // Kode Tiket Besar di Bawah QR
  ctx.textAlign = "center";
  ctx.fillStyle = "#A6A8AB";
  ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText("KODE TIKET RESMI (PINDAI DI PINTU MASUK)", width / 2, 1236);

  ctx.fillStyle = "#F5F3EE";
  ctx.font = '700 36px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(payload.ticketCode, width / 2, 1284);

  ctx.fillStyle = "#4B4E5A";
  ctx.font = '400 15px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(
    "UKM Teater 28 Universitas Siliwangi · Berlaku 1x masuk pada sesi terpilih",
    width / 2,
    1324
  );
  ctx.textAlign = "left";

  return canvas;
}

export async function downloadETicketPng(
  payload: ETicketCanvasPayload
): Promise<void> {
  const canvas = await renderETicketToCanvas(payload);
  const safeFileCode = payload.ticketCode.replace(/[^A-Za-z0-9-_]/g, "");
  const fileName = `E-Tiket-${safeFileCode || "Teater28"}.png`;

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
