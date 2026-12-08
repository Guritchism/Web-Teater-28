"use client";

import { useCallback, useEffect, useState } from "react";
import { ORGANIZATION_IDENTITY } from "@/data/organization";

const STORAGE_KEY = "t28_intro_played_v4";

/**
 * Animasi Pembuka Blur-to-Focus Logo UKM Teater 28.
 * - Background halaman tampil ter-blur halus (`backdrop-filter: blur(18px)` < 20px
 *   sesuai batas performa animasi blur Safari/mobile) dengan Logo 28 di tengah.
 * - Begitu halaman selesai dimuat, logo memudar halus dan latar langsung unblur
 *   (`blur(18px)` -> `blur(0px)` + `opacity: 1` -> `0`) menuju panggung Hero.
 * - Tampil sekali per sesi, dapat dilewati seketika dengan klik/ketuk atau Escape.
 */
export function StageIntroLoader() {
  const [phase, setPhase] = useState<"active" | "exiting" | "done">("active");

  const startExit = useCallback(() => {
    setPhase((current) => {
      if (current !== "active") return current;
      try {
        window.sessionStorage.setItem(STORAGE_KEY, "1");
      } catch {
        // Abaikan jika sessionStorage dibatasi browser
      }
      return "exiting";
    });
  }, []);

  useEffect(() => {
    const isActive = document.documentElement.dataset.introActive === "1";
    if (!isActive) {
      const doneTimer = window.setTimeout(() => setPhase("done"), 0);
      return () => window.clearTimeout(doneTimer);
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    let minElapsed = false;
    let docReady = document.readyState === "complete";

    const tryRelease = () => {
      if (minElapsed && docReady) {
        startExit();
      }
    };

    const minTimer = window.setTimeout(() => {
      minElapsed = true;
      tryRelease();
    }, 1250);

    const maxCapTimer = window.setTimeout(() => {
      startExit();
    }, 1900);

    const onLoad = () => {
      docReady = true;
      tryRelease();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
        startExit();
      }
    };

    if (!docReady) {
      window.addEventListener("load", onLoad, { once: true });
    }
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxCapTimer);
      window.removeEventListener("load", onLoad);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [startExit]);

  useEffect(() => {
    if (phase !== "exiting") return;

    document.body.style.overflow = "";
    const finishTimer = window.setTimeout(() => {
      delete document.documentElement.dataset.introActive;
      setPhase("done");
    }, 820);

    return () => window.clearTimeout(finishTimer);
  }, [phase]);

  if (phase === "done") {
    return null;
  }

  const isExiting = phase === "exiting";

  return (
    <div
      role="status"
      aria-label="Memuat panggung UKM Teater 28"
      onClick={startExit}
      data-exiting={isExiting ? "true" : "false"}
      className={`stage-intro-overlay fixed inset-0 z-[4000] select-none cursor-pointer items-center justify-center overflow-hidden ${
        isExiting ? "pointer-events-none" : ""
      }`}
    >
      {/* Lapisan Latar Frosted Blur -> Unblur Halus */}
      <div
        aria-hidden="true"
        className="stage-intro-backdrop absolute inset-0"
      />

      {/* Pusat Logo Murni + Sorot Hangat Tipis */}
      <div className="stage-intro-core relative z-10 flex flex-col items-center justify-center">
        <div
          aria-hidden="true"
          className="stage-intro-spotlight pointer-events-none absolute size-[240px] sm:size-[320px] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(231, 168, 89, 0.2) 0%, rgba(186, 22, 12, 0.08) 46%, rgba(12, 10, 9, 0) 72%)",
          }}
        />

        <div className="stage-intro-emblem relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={ORGANIZATION_IDENTITY.logoPath}
            alt="Logo UKM Teater 28 Universitas Siliwangi"
            width={148}
            height={146}
            loading="eager"
            decoding="sync"
            className="w-[116px] h-auto sm:w-[148px] object-contain"
          />
        </div>
      </div>
    </div>
  );
}
