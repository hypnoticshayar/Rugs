"use client";

import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const SERIES = "#a8532a"; // validated single-series colour against the card surface
const GRID = "#ece4d8";
const AXIS = "#8a8079";

function money(v: number, currency: string, compact = false) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, notation: compact ? "compact" : "standard", maximumFractionDigits: compact ? 1 : 2 }).format(v);
}

function ViewToggle({ table, setTable }: { table: boolean; setTable: (v: boolean) => void }) {
  return (
    <div className="flex gap-1 text-xs" role="group" aria-label="Chart view">
      {(["Chart", "Table"] as const).map((l) => (
        <button key={l} type="button" aria-pressed={(l === "Table") === table} onClick={() => setTable(l === "Table")} className={`rounded px-2 py-1 ${(l === "Table") === table ? "bg-secondary font-medium" : "text-muted-foreground hover:bg-muted"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

function TooltipBox({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div className="rounded-md border border-border bg-card px-3 py-2 text-xs shadow-sm">
      <p className="mb-1 font-medium">{title}</p>
      {rows.map(([k, v]) => (
        <p key={k} className="flex justify-between gap-4 text-muted-foreground"><span>{k}</span><span className="text-foreground tabular-nums">{v}</span></p>
      ))}
    </div>
  );
}

export function RevenueChart({ data, currency, title = "Net revenue" }: { data: { date: string; revenue: number; orders: number }[]; currency: string; title?: string }) {
  const [table, setTable] = useState(false);
  const label = (d: string) => (d.length === 7 ? new Date(`${d}-01T00:00:00`).toLocaleDateString("en-US", { month: "short", year: "2-digit" }) : new Date(`${d}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }));
  const empty = data.every((d) => d.revenue === 0 && d.orders === 0);
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-sans text-sm font-medium">{title}</h3>
        <ViewToggle table={table} setTable={setTable} />
      </div>
      {table ? (
        <div className="max-h-72 overflow-y-auto text-sm">
          <table className="w-full">
            <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1.5">Period</th><th className="text-right">Orders</th><th className="text-right">Revenue</th></tr></thead>
            <tbody className="divide-y divide-border">
              {data.map((d) => <tr key={d.date}><td className="py-1.5">{label(d.date)}</td><td className="text-right tabular-nums">{d.orders}</td><td className="text-right tabular-nums">{money(d.revenue, currency)}</td></tr>)}
            </tbody>
          </table>
        </div>
      ) : empty ? (
        <p className="flex h-64 items-center justify-center text-sm text-muted-foreground">No paid orders in this period yet.</p>
      ) : (
        <div className="h-64" role="img" aria-label={`${title} chart`}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={SERIES} stopOpacity={0.18} />
                  <stop offset="100%" stopColor={SERIES} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="date" tickFormatter={label} tick={{ fontSize: 11, fill: AXIS }} axisLine={false} tickLine={false} minTickGap={24} />
              <YAxis tickFormatter={(v) => money(v, currency, true)} tick={{ fontSize: 11, fill: AXIS }} axisLine={false} tickLine={false} width={56} />
              <Tooltip
                cursor={{ stroke: AXIS, strokeDasharray: "3 3" }}
                content={({ active, payload }) =>
                  active && payload?.length ? (
                    <TooltipBox title={label(String(payload[0].payload.date))} rows={[["Revenue", money(payload[0].payload.revenue, currency)], ["Orders", String(payload[0].payload.orders)]]} />
                  ) : null
                }
              />
              <Area type="linear" dataKey="revenue" stroke={SERIES} strokeWidth={2} fill="url(#rev)" activeDot={{ r: 4, stroke: "#fffdf9", strokeWidth: 2 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function BarList({ data, currency, title, valueLabel = "Revenue" }: { data: { name: string; value: number; extra?: string }[]; currency?: string; title: string; valueLabel?: string }) {
  const [table, setTable] = useState(false);
  const fmt = (v: number) => (currency ? money(v, currency) : v.toLocaleString());
  const rows = data.slice(0, 10);
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-sans text-sm font-medium">{title}</h3>
        {rows.length > 0 && <ViewToggle table={table} setTable={setTable} />}
      </div>
      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No data for this period.</p>
      ) : table ? (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1.5">Name</th><th className="text-right">{valueLabel}</th></tr></thead>
          <tbody className="divide-y divide-border">
            {rows.map((d) => <tr key={d.name}><td className="py-1.5">{d.name}{d.extra && <span className="ml-2 text-xs text-muted-foreground">{d.extra}</span>}</td><td className="text-right tabular-nums">{fmt(d.value)}</td></tr>)}
          </tbody>
        </table>
      ) : (
        <div style={{ height: Math.max(120, rows.length * 34) }} role="img" aria-label={`${title} chart`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 8, bottom: 0, left: 0 }} barCategoryGap={8}>
              <CartesianGrid horizontal={false} stroke={GRID} />
              <XAxis type="number" tickFormatter={(v) => (currency ? money(v, currency, true) : String(v))} tick={{ fontSize: 11, fill: AXIS }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 11, fill: "#5c544e" }} axisLine={false} tickLine={false} tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)} />
              <Tooltip cursor={{ fill: "rgba(0,0,0,0.04)" }} content={({ active, payload }) => (active && payload?.length ? <TooltipBox title={String(payload[0].payload.name)} rows={[[valueLabel, fmt(Number(payload[0].payload.value))], ...(payload[0].payload.extra ? [["", String(payload[0].payload.extra)] as [string, string]] : [])]} /> : null)} />
              <Bar dataKey="value" fill={SERIES} radius={[0, 4, 4, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
