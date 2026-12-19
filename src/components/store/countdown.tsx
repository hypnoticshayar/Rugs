"use client";

import { useEffect, useState } from "react";

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

/** Counts down to a real campaign end time. Renders nothing once the time has passed. */
export function Countdown({ endsAt, className }: { endsAt: string; className?: string }) {
  const end = new Date(endsAt).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // Start on the client only, so server and client markup match.
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  if (now === null || end <= now) return null;
  const p = parts(end - now);
  return (
    <div className={className} role="timer" aria-label={`Sale ends in ${p.d} days ${p.h} hours`}>
      <div className="flex gap-3">
        {[
          [p.d, "Days"],
          [p.h, "Hours"],
          [p.m, "Min"],
          [p.s, "Sec"],
        ].map(([v, l]) => (
          <div key={l} className="min-w-14 border border-current/25 px-2 py-2 text-center">
            <div className="font-display text-2xl tabular-nums">{String(v).padStart(2, "0")}</div>
            <div className="text-[10px] tracking-[0.2em] uppercase opacity-70">{l}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
