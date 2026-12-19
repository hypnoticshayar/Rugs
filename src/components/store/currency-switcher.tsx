"use client";

import { useTransition } from "react";
import { setCurrency } from "@/app/actions/preferences";

export function CurrencySwitcher({ current, options, className }: { current: string; options: { code: string; symbol: string }[]; className?: string }) {
  const [pending, start] = useTransition();
  if (options.length <= 1) return null;
  return (
    <label className={className}>
      <span className="sr-only">Currency</span>
      <select
        value={current}
        disabled={pending}
        onChange={(e) => start(() => void setCurrency(e.target.value))}
        className="cursor-pointer bg-transparent text-xs tracking-wide outline-none"
      >
        {options.map((o) => (
          <option key={o.code} value={o.code}>
            {o.code}
          </option>
        ))}
      </select>
    </label>
  );
}
