"use client";

import { useEffect, useState } from "react";

interface EventCountdownProps {
  targetIso: string;
}

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isPast: boolean;
}

function computeRemaining(targetIso: string): CountdownParts {
  const targetMs = new Date(targetIso).getTime();
  if (Number.isNaN(targetMs)) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true };
  }

  const diff = targetMs - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return { days, hours, minutes, seconds, isPast: false };
}

function padTwo(value: number): string {
  return String(value).padStart(2, "0");
}

export function EventCountdown({ targetIso }: EventCountdownProps) {
  const [remaining, setRemaining] = useState<CountdownParts | null>(null);

  useEffect(() => {
    const update = () => {
      setRemaining(computeRemaining(targetIso));
    };
    const initialTimer = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 1000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [targetIso]);

  if (remaining?.isPast) {
    return (
      <p className="text-xs font-medium uppercase tracking-[0.12em] text-accent-gold">
        Pementasan sedang berlangsung / segera dimulai
      </p>
    );
  }

  const items = remaining
    ? [
        { label: "Hari", value: padTwo(remaining.days) },
        { label: "Jam", value: padTwo(remaining.hours) },
        { label: "Menit", value: padTwo(remaining.minutes) },
        { label: "Detik", value: padTwo(remaining.seconds) },
      ]
    : [
        { label: "Hari", value: "--" },
        { label: "Jam", value: "--" },
        { label: "Menit", value: "--" },
        { label: "Detik", value: "--" },
      ];

  return (
    <div
      aria-label="Hitung mundur menuju pementasan"
      className="inline-flex items-center divide-x divide-border-subtle border border-border-subtle bg-canvas/85"
    >
      {items.map((item) => (
        <div key={item.label} className="px-3.5 py-2.5 text-center min-w-[62px]">
          <p className="numeric-tabular text-lg md:text-xl font-medium leading-none text-accent-gold">
            {item.value}
          </p>
          <p className="mt-1.5 text-[10px] uppercase tracking-[0.12em] text-text-secondary">
            {item.label}
          </p>
        </div>
      ))}
    </div>
  );
}
