"use client";

export type ScannerAudioIndicator = "green" | "yellow" | "red";

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx) return null;

  if (!sharedAudioContext || sharedAudioContext.state === "closed") {
    sharedAudioContext = new AudioCtx();
  }

  if (sharedAudioContext.state === "suspended") {
    void sharedAudioContext.resume().catch(() => {
      // Abaikan jika browser belum memberi izin audio
    });
  }

  return sharedAudioContext;
}

function scheduleTone(
  ctx: AudioContext,
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType,
  peakGain: number
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/**
 * Menghasilkan umpan balik suara bersih langsung lewat Web Audio API
 * tanpa bergantung pada file MP3 eksternal.
 */
export function playScannerFeedbackSound(
  indicator: ScannerAudioIndicator
): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (indicator === "green") {
      // Nada naik jernih: konfirmasi tiket valid / rombongan berhasil masuk
      scheduleTone(ctx, 880, 0, 0.09, "sine", 0.16);
      scheduleTone(ctx, 1174.66, 0.085, 0.14, "sine", 0.18);
      return;
    }

    if (indicator === "yellow") {
      // Nada peringatan ganda: sudah check-in atau mitra belum lunas
      scheduleTone(ctx, 587.33, 0, 0.11, "triangle", 0.18);
      scheduleTone(ctx, 523.25, 0.13, 0.14, "triangle", 0.16);
      return;
    }

    // Merah: nada rendah tegas saat tiket tidak valid, beda sesi, atau kuota habis
    scheduleTone(ctx, 240, 0, 0.13, "sawtooth", 0.12);
    scheduleTone(ctx, 175, 0.15, 0.2, "sawtooth", 0.14);
  } catch {
    // Jangan gagalkan alur scanner bila Web Audio diblokir perangkat
  }
}
