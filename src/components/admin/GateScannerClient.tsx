"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Html5Qrcode as Html5QrcodeType } from "html5-qrcode";

import type {
  InspectCodeResult,
  ScannerHistoryItem,
  ScannerSessionSummary,
} from "@/lib/queries/scanner";
import { formatDateTimeWib, formatRupiah } from "@/lib/utils/format";
import {
  playScannerFeedbackSound,
  type ScannerAudioIndicator,
} from "@/lib/utils/scanner-audio";

interface GateScannerClientProps {
  initialSessions: ScannerSessionSummary[];
}

interface ScanBannerState {
  indicator: ScannerAudioIndicator;
  title: string;
  message: string;
  code: string;
  subline?: string;
}

function formatWibTimeOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(d);
}

function paymentBadgeLabel(status: "unpaid" | "dp" | "paid"): string {
  if (status === "paid") return "LUNAS";
  if (status === "dp") return "DP (BELUM LUNAS)";
  return "BELUM BAYAR";
}

export function GateScannerClient({ initialSessions }: GateScannerClientProps) {
  const [sessions, setSessions] = useState<ScannerSessionSummary[]>(initialSessions);
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    initialSessions[0]?.session_id ?? ""
  );
  const [mode, setMode] = useState<"group" | "single">("group");
  const [manualCode, setManualCode] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [banner, setBanner] = useState<ScanBannerState | null>(null);
  const [pendingPartner, setPendingPartner] = useState<
    NonNullable<InspectCodeResult["partner_allocation"]> | null
  >(null);
  const [groupQuantity, setGroupQuantity] = useState<number>(1);
  const [liveHistoryBySession, setLiveHistoryBySession] = useState<
    Record<string, ScannerHistoryItem[]>
  >(() => {
    const map: Record<string, ScannerHistoryItem[]> = {};
    for (const s of initialSessions) {
      map[s.session_id] = s.recent_logs;
    }
    return map;
  });

  const qrInstanceRef = useRef<Html5QrcodeType | null>(null);
  const lastCameraDecodeRef = useRef<{ code: string; at: number }>({
    code: "",
    at: 0,
  });
  const handleCodeRef = useRef<(raw: string) => Promise<void>>(async () => {});

  const activeSession = useMemo(
    () => sessions.find((s) => s.session_id === selectedSessionId) ?? null,
    [sessions, selectedSessionId]
  );

  const activeHistory = useMemo(() => {
    if (!selectedSessionId) return [];
    return liveHistoryBySession[selectedSessionId] ?? [];
  }, [liveHistoryBySession, selectedSessionId]);

  // Countdown cooldown 3 detik untuk Mode Satuan (+1)
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const refreshSessions = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/scanner/sessions", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const payload = (await res.json()) as {
        ok: boolean;
        sessions?: ScannerSessionSummary[];
      };
      if (payload.ok && payload.sessions) {
        setSessions(payload.sessions);
      }
    } catch {
      // Abaikan kegagalan polling diam-diam
    }
  }, []);

  const stopCamera = useCallback(async () => {
    const instance = qrInstanceRef.current;
    qrInstanceRef.current = null;
    setCameraActive(false);

    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
    } catch {
      // Abaikan error stop bila kamera sudah berhenti
    }
    try {
      instance.clear();
    } catch {
      // Abaikan error clear DOM
    }
  }, []);

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const startCamera = useCallback(async () => {
    if (cameraActive || cameraStarting) return;
    setCameraError(null);
    setCameraStarting(true);

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const reader = new Html5Qrcode("gate-qr-reader", { verbose: false });
      qrInstanceRef.current = reader;

      await reader.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 220, height: 220 },
          aspectRatio: 1,
        },
        (decodedText) => {
          const clean = decodedText.trim().toUpperCase();
          if (!clean) return;
          const now = Date.now();
          if (
            lastCameraDecodeRef.current.code === clean &&
            now - lastCameraDecodeRef.current.at < 2800
          ) {
            return;
          }
          lastCameraDecodeRef.current = { code: clean, at: now };
          void handleCodeRef.current(clean);
        },
        () => {
          // Abaikan frame tanpa QR
        }
      );

      setCameraActive(true);
    } catch (err) {
      qrInstanceRef.current = null;
      setCameraActive(false);
      const msg =
        err instanceof Error
          ? err.message
          : "Kamera tidak dapat diakses pada perangkat ini.";
      setCameraError(
        `Kamera tidak aktif (${msg}). Gunakan input kode manual di sebelah kanan.`
      );
    } finally {
      setCameraStarting(false);
    }
  }, [cameraActive, cameraStarting]);

  const appendHistoryItem = useCallback(
    (sessionId: string, item: ScannerHistoryItem) => {
      setLiveHistoryBySession((prev) => {
        const current = prev[sessionId] ?? [];
        return {
          ...prev,
          [sessionId]: [item, ...current].slice(0, 10),
        };
      });
    },
    []
  );

  const executeCheckin = useCallback(
    async (
      code: string,
      checkinMode: "group" | "single",
      quantityEntered?: number
    ) => {
      if (!selectedSessionId) return;
      setIsProcessing(true);

      try {
        const res = await fetch("/api/admin/scanner/checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            session_id: selectedSessionId,
            code,
            mode: checkinMode,
            quantity_entered: quantityEntered,
          }),
        });

        const data = (await res.json()) as {
          ok: boolean;
          kind?: "single" | "partner" | "unknown";
          code?: string;
          indicator?: ScannerAudioIndicator;
          message?: string;
          error?: string;
          payment_warning?: boolean;
          quantity_entered?: number;
          checked_in_at?: string;
          ticket?: {
            ticket_code: string;
            holder_name: string;
            holder_institution: string;
            source_type: string;
            tier_name: string;
          } | null;
          partner?: {
            partner_code: string;
            school_or_partner_name: string;
            pic_name: string;
            checked_in_count: number;
            ticket_quantity: number;
            remaining: number;
            payment_status: "unpaid" | "dp" | "paid";
          } | null;
        };

        if (!res.ok && !data.indicator) {
          setBanner({
            indicator: "red",
            title: "GAGAL MEMPROSES CHECK-IN",
            message: data.error ?? "Terjadi gangguan server saat validasi.",
            code,
          });
          if (soundEnabled) playScannerFeedbackSound("red");
          return;
        }

        const indicator: ScannerAudioIndicator = data.indicator ?? "red";
        if (soundEnabled) {
          playScannerFeedbackSound(indicator);
        }

        const nowIso = data.checked_in_at ?? new Date().toISOString();

        if (data.kind === "partner" && data.partner) {
          const p = data.partner;
          setBanner({
            indicator,
            title:
              indicator === "green"
                ? `ROMBONGAN MASUK (+${data.quantity_entered ?? 1})`
                : indicator === "yellow"
                  ? `MASUK DENGAN CATATAN BAYAR (+${data.quantity_entered ?? 1})`
                  : "CHECK-IN KOLEKTIF DITOLAK",
            message: data.message ?? "",
            code: p.partner_code,
            subline: `${p.school_or_partner_name} · Masuk ${p.checked_in_count}/${p.ticket_quantity} (Sisa ${p.remaining})`,
          });

          if (data.ok) {
            setPendingPartner(null);
            appendHistoryItem(selectedSessionId, {
              id: `live-p-${Date.now()}-${Math.random()}`,
              kind: "partner",
              code: p.partner_code,
              holder_or_school: p.school_or_partner_name,
              detail: `Kolektif · PIC ${p.pic_name} (${paymentBadgeLabel(p.payment_status)})`,
              quantity_entered: data.quantity_entered ?? 1,
              indicator,
              message: data.message ?? "Masuk rombongan",
              checked_in_at: nowIso,
            });
            if (checkinMode === "single") {
              setCooldownSeconds(3);
            }
          }
        } else {
          const t = data.ticket;
          setBanner({
            indicator,
            title:
              indicator === "green"
                ? "TIKET VALID · SILAKAN MASUK"
                : indicator === "yellow"
                  ? "TIKET SUDAH PERNAH CHECK-IN"
                  : "TIKET DITOLAK / TIDAK VALID",
            message: data.message ?? "",
            code: t?.ticket_code ?? code,
            subline: t
              ? `${t.holder_name}${t.holder_institution ? ` (${t.holder_institution})` : ""} · ${t.tier_name}`
              : undefined,
          });

          if (data.ok && t) {
            appendHistoryItem(selectedSessionId, {
              id: `live-t-${Date.now()}-${Math.random()}`,
              kind: "single",
              code: t.ticket_code,
              holder_or_school: t.holder_name,
              detail: `${t.tier_name}${t.holder_institution ? ` · ${t.holder_institution}` : ""}`,
              quantity_entered: 1,
              indicator: "green",
              message: "Check-in satuan berhasil",
              checked_in_at: nowIso,
            });
          }
        }

        await refreshSessions();
      } catch {
        setBanner({
          indicator: "red",
          title: "KONEKSI TERGANGGU",
          message: "Gagal menghubungi server check-in. Coba pindai ulang.",
          code,
        });
        if (soundEnabled) playScannerFeedbackSound("red");
      } finally {
        setIsProcessing(false);
      }
    },
    [appendHistoryItem, refreshSessions, selectedSessionId, soundEnabled]
  );

  const handleProcessCode = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      if (!code || !selectedSessionId || isProcessing) return;

      if (mode === "single" && cooldownSeconds > 0) {
        return;
      }

      setIsProcessing(true);
      try {
        const inspectRes = await fetch("/api/admin/scanner/inspect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            session_id: selectedSessionId,
            code,
          }),
        });

        const inspectPayload = (await inspectRes.json()) as {
          ok: boolean;
          inspection?: InspectCodeResult;
          error?: string;
        };

        if (!inspectRes.ok || !inspectPayload.inspection) {
          setBanner({
            indicator: "red",
            title: "GAGAL MEMERIKSA KODE",
            message: inspectPayload.error ?? "Kode gagal diperiksa.",
            code,
          });
          if (soundEnabled) playScannerFeedbackSound("red");
          return;
        }

        const inspection = inspectPayload.inspection;

        // Jika Master QR kolektif dalam Mode Rombongan yang valid & masih punya sisa:
        // buka panel konfirmasi cepat jumlah yang masuk
        if (
          inspection.kind === "partner" &&
          mode === "group" &&
          inspection.session_match &&
          inspection.partner_allocation &&
          inspection.partner_allocation.remaining > 0
        ) {
          const alloc = inspection.partner_allocation;
          setPendingPartner(alloc);
          setGroupQuantity(alloc.remaining);
          setBanner({
            indicator: alloc.payment_status === "paid" ? "green" : "yellow",
            title:
              alloc.payment_status === "paid"
                ? "MASTER QR KOLEKTIF TERDETEKSI"
                : "PERINGATAN STATUS PEMBAYARAN MITRA",
            message: inspection.message,
            code: alloc.partner_code,
            subline: `${alloc.school_or_partner_name} · Sisa kuota ${alloc.remaining} dari ${alloc.ticket_quantity} kursi`,
          });
          if (soundEnabled && alloc.payment_status !== "paid") {
            playScannerFeedbackSound("yellow");
          }
          setManualCode("");
          return;
        }

        // Selain itu (tiket satuan, kolektif mode +1, tidak valid, beda sesi, atau kuota habis):
        // jalankan RPC atomik check-in
        setIsProcessing(false);
        setManualCode("");
        await executeCheckin(code, mode, 1);
      } catch {
        setBanner({
          indicator: "red",
          title: "KONEKSI GAGAL",
          message: "Tidak dapat memeriksa kode pada server.",
          code,
        });
        if (soundEnabled) playScannerFeedbackSound("red");
      } finally {
        setIsProcessing(false);
      }
    },
    [
      cooldownSeconds,
      executeCheckin,
      isProcessing,
      mode,
      selectedSessionId,
      soundEnabled,
    ]
  );

  useEffect(() => {
    handleCodeRef.current = handleProcessCode;
  }, [handleProcessCode]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    await handleProcessCode(manualCode);
  };

  const handleConfirmGroupEntry = async () => {
    if (!pendingPartner) return;
    const boundedQty = Math.max(
      1,
      Math.min(groupQuantity, pendingPartner.remaining)
    );
    await executeCheckin(pendingPartner.partner_code, "group", boundedQty);
  };

  if (sessions.length === 0) {
    return (
      <div className="border border-[#20252B] bg-[#000000] p-8 text-center">
        <p className="font-serif text-2xl text-[#FFFFFF]">
          Belum Ada Sesi Aktif untuk Gate Scanner
        </p>
        <p className="mx-auto mt-2 max-w-lg text-sm text-[#A6A8AB]">
          Buat pementasan dan aktifkan minimal satu sesi pertunjukan berstatus
          &ldquo;Published&rdquo; pada menu Pementasan &amp; Kuota sebelum
          membuka pintu gedung.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Bar Pilih Sesi + Counter Real-time */}
      <section className="grid gap-4 border border-[#20252B] bg-[#000000] p-4 sm:p-5 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <label
            htmlFor="scanner-session-select"
            className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A6A8AB]"
          >
            Sesi Pertunjukan Aktif
          </label>
          <select
            id="scanner-session-select"
            value={selectedSessionId}
            onChange={(e) => {
              setSelectedSessionId(e.target.value);
              setPendingPartner(null);
              setBanner(null);
            }}
            className="mt-2 w-full border border-[#20252B] bg-[#141414] px-3 py-2.5 text-sm text-[#FFFFFF] focus:border-[#E5A93B]"
          >
            {sessions.map((s) => (
              <option key={s.session_id} value={s.session_id}>
                {s.event_title} · {s.session_name} ({formatDateTimeWib(s.session_datetime)})
              </option>
            ))}
          </select>
          {activeSession && (
            <p className="mt-2 text-xs text-[#A6A8AB]">
              Lokasi:{" "}
              <span className="text-[#F5F3EE]">
                {activeSession.venue || "Gedung Pertunjukan"}
              </span>{" "}
              · Status:{" "}
              <span className="uppercase text-[#E5A93B]">
                {activeSession.event_status}
              </span>
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 border-t border-[#20252B] pt-4 lg:col-span-6 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
          <div className="border border-[#20252B] bg-[#02070E] p-3">
            <p className="text-[11px] uppercase tracking-[0.1em] text-[#A6A8AB]">
              Total Masuk
            </p>
            <p className="numeric-tabular mt-1 text-xl font-bold text-[#FFFFFF] sm:text-2xl">
              {activeSession?.total_checked_in ?? 0}
              <span className="text-sm font-normal text-[#A6A8AB]">
                /{activeSession?.total_expected ?? 0}
              </span>
            </p>
          </div>
          <div className="border border-[#20252B] bg-[#02070E] p-3">
            <p className="text-[11px] uppercase tracking-[0.1em] text-[#A6A8AB]">
              Tiket Satuan
            </p>
            <p className="numeric-tabular mt-1 text-xl font-bold text-[#FFFFFF] sm:text-2xl">
              {activeSession?.single_tickets_checked_in ?? 0}
              <span className="text-sm font-normal text-[#A6A8AB]">
                /{activeSession?.single_tickets_total ?? 0}
              </span>
            </p>
          </div>
          <div className="border border-[#20252B] bg-[#02070E] p-3">
            <p className="text-[11px] uppercase tracking-[0.1em] text-[#A6A8AB]">
              Kolektif Mitra
            </p>
            <p className="numeric-tabular mt-1 text-xl font-bold text-[#FFFFFF] sm:text-2xl">
              {activeSession?.partner_checked_in_total ?? 0}
              <span className="text-sm font-normal text-[#A6A8AB]">
                /{activeSession?.partner_quota_total ?? 0}
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* Kontrol Mode Kolektif + Audio + Refresh */}
      <section className="flex flex-wrap items-center justify-between gap-3 border border-[#20252B] bg-[#000000] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#A6A8AB]">
            Mode Scan Master QR:
          </span>
          <button
            type="button"
            onClick={() => {
              setMode("group");
              setCooldownSeconds(0);
            }}
            className={`border px-3 py-2 text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
              mode === "group"
                ? "border-[#E5A93B] bg-[#E5A93B] text-[#000000]"
                : "border-[#20252B] bg-[#141414] text-[#F5F3EE] hover:border-[#4B4E5A]"
            }`}
          >
            Mode Rombongan
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("single");
              setPendingPartner(null);
            }}
            className={`border px-3 py-2 text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
              mode === "single"
                ? "border-[#E5A93B] bg-[#E5A93B] text-[#000000]"
                : "border-[#20252B] bg-[#141414] text-[#F5F3EE] hover:border-[#4B4E5A]"
            }`}
          >
            Mode Satuan (+1)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className={`border px-3 py-2 text-xs font-semibold uppercase tracking-[0.08em] ${
              soundEnabled
                ? "border-[#16A34A] bg-[#02070E] text-[#F5F3EE]"
                : "border-[#20252B] bg-[#141414] text-[#A6A8AB]"
            }`}
          >
            Audio: {soundEnabled ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            onClick={() => void refreshSessions()}
            className="border border-[#20252B] bg-[#141414] px-3 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#F5F3EE] hover:border-[#4B4E5A]"
          >
            Segarkan Counter
          </button>
        </div>
      </section>

      {/* Banner Hasil Validasi Kontras Tinggi */}
      {banner && (
        <section
          role="status"
          aria-live="polite"
          className={`border-2 p-5 ${
            banner.indicator === "green"
              ? "border-[#16A34A] bg-[#16A34A] text-[#000000]"
              : banner.indicator === "yellow"
                ? "border-[#D97706] bg-[#D97706] text-[#000000]"
                : "border-[#DC2626] bg-[#DC2626] text-[#FFFFFF]"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em]">
                {banner.title}
              </p>
              <p className="numeric-tabular mt-1 text-2xl font-bold tracking-tight">
                {banner.code}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="border border-current px-2.5 py-1 text-xs font-semibold uppercase"
            >
              Tutup
            </button>
          </div>
          <p className="mt-2 text-sm font-medium">{banner.message}</p>
          {banner.subline && (
            <p className="mt-1 text-xs font-semibold opacity-90">
              {banner.subline}
            </p>
          )}
        </section>
      )}

      {/* Panel Konfirmasi Rombongan Kolektif */}
      {pendingPartner && (
        <section className="border-2 border-[#E5A93B] bg-[#000000] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#20252B] pb-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E5A93B]">
                Konfirmasi Masuk Rombongan Kolektif
              </p>
              <h2 className="mt-1 font-serif text-2xl text-[#FFFFFF]">
                {pendingPartner.school_or_partner_name}
              </h2>
              <p className="mt-1 text-xs text-[#A6A8AB]">
                PIC: <span className="text-[#F5F3EE]">{pendingPartner.pic_name}</span>{" "}
                (<span className="numeric-tabular">{pendingPartner.pic_phone}</span>) ·{" "}
                Kategori: <span className="text-[#F5F3EE]">{pendingPartner.tier_name}</span>
              </p>
            </div>

            <div
              className={`border px-3 py-1.5 text-xs font-bold uppercase tracking-[0.1em] ${
                pendingPartner.payment_status === "paid"
                  ? "border-[#16A34A] bg-[#16A34A] text-[#000000]"
                  : "border-[#D97706] bg-[#D97706] text-[#000000]"
              }`}
            >
              {paymentBadgeLabel(pendingPartner.payment_status)} ·{" "}
              <span className="numeric-tabular">
                {formatRupiah(pendingPartner.agreed_amount)}
              </span>
            </div>
          </div>

          {pendingPartner.payment_status !== "paid" && (
            <div className="mt-4 border border-[#D97706] bg-[#141414] px-4 py-3 text-xs text-[#F5F3EE]">
              <strong className="uppercase text-[#D97706]">Peringatan Kuning:</strong>{" "}
              Pembayaran sekolah/mitra berstatus{" "}
              <strong>{paymentBadgeLabel(pendingPartner.payment_status)}</strong>.
              Rombongan tetap dapat dikonfirmasi masuk bila telah disetujui panitia di pintu.
            </div>
          )}

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="border border-[#20252B] bg-[#141414] p-3">
              <p className="text-[11px] uppercase tracking-[0.1em] text-[#A6A8AB]">
                Kuota Kesepakatan
              </p>
              <p className="numeric-tabular mt-1 text-xl font-bold text-[#FFFFFF]">
                {pendingPartner.ticket_quantity} orang
              </p>
            </div>
            <div className="border border-[#20252B] bg-[#141414] p-3">
              <p className="text-[11px] uppercase tracking-[0.1em] text-[#A6A8AB]">
                Sudah Masuk Gate
              </p>
              <p className="numeric-tabular mt-1 text-xl font-bold text-[#F5F3EE]">
                {pendingPartner.checked_in_count} orang
              </p>
            </div>
            <div className="border border-[#20252B] bg-[#141414] p-3">
              <p className="text-[11px] uppercase tracking-[0.1em] text-[#A6A8AB]">
                Sisa Belum Masuk
              </p>
              <p className="numeric-tabular mt-1 text-xl font-bold text-[#E5A93B]">
                {pendingPartner.remaining} orang
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <label
                htmlFor="group-entry-qty"
                className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#A6A8AB]"
              >
                Jumlah Siswa/Penonton Masuk Sekarang (Maks.{" "}
                <span className="numeric-tabular">{pendingPartner.remaining}</span>)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="group-entry-qty"
                  type="number"
                  min={1}
                  max={pendingPartner.remaining}
                  value={groupQuantity}
                  onChange={(e) => {
                    const val = Number.parseInt(e.target.value, 10);
                    if (Number.isNaN(val)) {
                      setGroupQuantity(1);
                    } else {
                      setGroupQuantity(
                        Math.max(1, Math.min(val, pendingPartner.remaining))
                      );
                    }
                  }}
                  className="numeric-tabular w-28 border border-[#20252B] bg-[#141414] px-3 py-2.5 text-base font-bold text-[#FFFFFF] focus:border-[#E5A93B]"
                />
                <button
                  type="button"
                  onClick={() => setGroupQuantity(pendingPartner.remaining)}
                  className="border border-[#20252B] bg-[#141414] px-3 py-2.5 text-xs font-semibold text-[#F5F3EE] hover:border-[#4B4E5A]"
                >
                  Masuk Semua ({pendingPartner.remaining})
                </button>
                {[1, 5, 10].map((preset) =>
                  preset <= pendingPartner.remaining ? (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setGroupQuantity(preset)}
                      className="numeric-tabular border border-[#20252B] bg-[#141414] px-3 py-2.5 text-xs font-semibold text-[#A6A8AB] hover:text-[#FFFFFF]"
                    >
                      {preset}
                    </button>
                  ) : null
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingPartner(null)}
                className="border border-[#20252B] bg-[#141414] px-4 py-3 text-xs font-semibold uppercase tracking-[0.1em] text-[#A6A8AB] hover:text-[#FFFFFF]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => void handleConfirmGroupEntry()}
                className="border border-[#FF1B12] bg-[#FF1B12] px-5 py-3 text-xs font-bold uppercase tracking-[0.12em] text-[#FFFFFF] hover:bg-[#C8140D] disabled:opacity-50"
              >
                {isProcessing
                  ? "Memproses..."
                  : `Konfirmasi Masuk (+${groupQuantity})`}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Grid Utama: Kamera Scanner & Input Manual */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Kolom Kamera Web */}
        <section className="border border-[#20252B] bg-[#000000] p-4 sm:p-5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#20252B] pb-3">
            <div>
              <h2 className="font-serif text-xl text-[#FFFFFF]">
                Kamera QR Gate
              </h2>
              <p className="text-xs text-[#A6A8AB]">
                Arahkan kamera ke kode QR E-Tiket atau Master QR Sekolah.
              </p>
            </div>

            {!cameraActive ? (
              <button
                type="button"
                disabled={cameraStarting}
                onClick={() => void startCamera()}
                className="border border-[#FF1B12] bg-[#FF1B12] px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#FFFFFF] hover:bg-[#C8140D] disabled:opacity-50"
              >
                {cameraStarting ? "Membuka Kamera..." : "Aktifkan Kamera"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="border border-[#20252B] bg-[#141414] px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#F5F3EE] hover:border-[#4B4E5A]"
              >
                Jeda Kamera
              </button>
            )}
          </div>

          {cooldownSeconds > 0 && mode === "single" && (
            <div className="mt-3 border border-[#E5A93B] bg-[#141414] px-4 py-2.5 text-xs font-semibold text-[#E5A93B]">
              Jeda anti-double-scan Mode Satuan (+1):{" "}
              <span className="numeric-tabular font-bold">
                {cooldownSeconds} detik
              </span>
            </div>
          )}

          {cameraError && (
            <div className="mt-3 border border-[#DC2626] bg-[#141414] px-4 py-3 text-xs text-[#F5F3EE]">
              {cameraError}
            </div>
          )}

          <div className="mt-4 overflow-hidden border border-[#20252B] bg-[#02070E]">
            <div
              id="gate-qr-reader"
              className="min-h-[260px] w-full bg-[#000000]"
            />
            {!cameraActive && !cameraStarting && (
              <div className="border-t border-[#20252B] px-4 py-3 text-center text-xs text-[#A6A8AB]">
                Kamera sedang dijeda. Tekan &ldquo;Aktifkan Kamera&rdquo; untuk
                memindai QR secara langsung.
              </div>
            )}
          </div>
        </section>

        {/* Kolom Input Manual & Panduan Singkat */}
        <section className="flex flex-col justify-between border border-[#20252B] bg-[#000000] p-4 sm:p-5 lg:col-span-6">
          <div>
            <div className="border-b border-[#20252B] pb-3">
              <h2 className="font-serif text-xl text-[#FFFFFF]">
                Input Kode Manual
              </h2>
              <p className="text-xs text-[#A6A8AB]">
                Cadangan jika QR sulit terbaca kamera atau verifikasi kode teks.
              </p>
            </div>

            <form onSubmit={handleManualSubmit} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="manual-ticket-code"
                  className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A6A8AB]"
                >
                  Kode Tiket / Master QR
                </label>
                <input
                  id="manual-ticket-code"
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                  placeholder="Contoh: T28-A1B2C3 atau MITRA-SMAN1"
                  autoComplete="off"
                  className="numeric-tabular mt-2 w-full border border-[#20252B] bg-[#141414] px-3.5 py-3 text-base font-semibold uppercase tracking-[0.04em] text-[#FFFFFF] placeholder:text-[#4B4E5A] focus:border-[#E5A93B]"
                />
              </div>

              <button
                type="submit"
                disabled={
                  isProcessing ||
                  !manualCode.trim() ||
                  (mode === "single" && cooldownSeconds > 0)
                }
                className="w-full border border-[#FF1B12] bg-[#FF1B12] px-4 py-3 text-xs font-bold uppercase tracking-[0.14em] text-[#FFFFFF] hover:bg-[#C8140D] disabled:opacity-50"
              >
                {isProcessing
                  ? "Memeriksa Kode..."
                  : mode === "single" && cooldownSeconds > 0
                    ? `Tunggu Jeda (${cooldownSeconds} dtk)`
                    : mode === "group"
                      ? "Periksa & Validasi Kode"
                      : "Check-In Satuan (+1)"}
              </button>
            </form>
          </div>

          <div className="mt-6 border border-[#20252B] bg-[#02070E] p-4 text-xs leading-relaxed text-[#A6A8AB]">
            <p className="font-semibold uppercase tracking-[0.12em] text-[#F5F3EE]">
              Panduan Petugas Pintu
            </p>
            <ul className="mt-2 space-y-1.5">
              <li>
                • <strong className="text-[#16A34A]">Hijau</strong>: Tiket atau
                Master QR lunas sah masuk.
              </li>
              <li>
                • <strong className="text-[#D97706]">Kuning</strong>: Tiket
                pernah check-in atau mitra berstatus DP/Belum Bayar.
              </li>
              <li>
                • <strong className="text-[#DC2626]">Merah</strong>: Kode tidak
                dikenal, beda sesi pertunjukan, atau kuota rombongan sudah habis.
              </li>
            </ul>
          </div>
        </section>
      </div>

      {/* Riwayat 10 Pindaian Terakhir */}
      <section className="border border-[#20252B] bg-[#000000]">
        <div className="flex items-center justify-between border-b border-[#20252B] px-4 py-3 sm:px-5">
          <h2 className="font-serif text-xl text-[#FFFFFF]">
            Riwayat 10 Check-In Terakhir
          </h2>
          <span className="numeric-tabular text-xs text-[#A6A8AB]">
            {activeHistory.length} aktivitas sesi ini
          </span>
        </div>

        {activeHistory.length === 0 ? (
          <div className="p-6 text-center text-sm text-[#A6A8AB]">
            Belum ada penonton check-in pada sesi ini.
          </div>
        ) : (
          <div className="divide-y divide-[#20252B]">
            {activeHistory.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-block h-2.5 w-2.5 ${
                        item.indicator === "green"
                          ? "bg-[#16A34A]"
                          : item.indicator === "yellow"
                            ? "bg-[#D97706]"
                            : "bg-[#DC2626]"
                      }`}
                    />
                    <span className="numeric-tabular text-sm font-bold text-[#FFFFFF]">
                      {item.code}
                    </span>
                    <span className="border border-[#20252B] bg-[#141414] px-2 py-0.5 text-[11px] font-semibold uppercase text-[#E5A93B]">
                      +{item.quantity_entered}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm text-[#F5F3EE]">
                    {item.holder_or_school}
                  </p>
                  <p className="truncate text-xs text-[#A6A8AB]">
                    {item.detail}: {item.message}
                  </p>
                </div>

                <div className="numeric-tabular text-right text-xs text-[#A6A8AB]">
                  {formatWibTimeOnly(item.checked_in_at)} WIB
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
