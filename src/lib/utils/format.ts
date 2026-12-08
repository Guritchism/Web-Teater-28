/**
 * Utilitas pemformatan angka, nominal transfer, dan tanggal/jam WIB.
 * Seluruh angka pada UI memakai Satoshi `.numeric-tabular` (bebas monospace).
 */

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `Rp ${new Intl.NumberFormat("id-ID").format(safe)}`;
}

/**
 * Memisahkan string nominal terformat agar 3 digit kode unik terakhir dapat disorot tegas.
 * Contoh: totalAmount=50321, uniqueCode=321 -> { prefix: "Rp 50.", suffix: "321" }.
 */
export function splitTransferAmount(
  totalAmount: number,
  uniqueCode: number
): { prefix: string; suffix: string } {
  const formatted = formatRupiah(totalAmount);
  if (!uniqueCode || uniqueCode <= 0) {
    return { prefix: formatted, suffix: "" };
  }

  const suffix = formatted.slice(-3);
  const prefix = formatted.slice(0, -3);
  return { prefix, suffix };
}

export function formatDateTimeWib(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const datePart = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);

  const timePart = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(date);

  return `${datePart} · ${timePart} WIB`;
}

export function formatShortDateWib(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export function formatSessionRangeWib(isos: string[]): string {
  const valid = isos
    .map((iso) => new Date(iso))
    .filter((d) => !Number.isNaN(d.getTime()))
    .sort((a, b) => a.getTime() - b.getTime());

  if (valid.length === 0) return "Jadwal sesi belum ditentukan";

  const first = formatShortDateWib(valid[0].toISOString());
  if (valid.length === 1) return first;

  const last = formatShortDateWib(valid[valid.length - 1].toISOString());
  return first === last ? first : `${first} – ${last}`;
}
