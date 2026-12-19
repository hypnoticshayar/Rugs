import Link from "next/link";
import { cn } from "@/lib/utils";
import { RANGE_LABELS, type DateRange } from "@/lib/analytics";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-lg border border-border bg-card", className)}>
      {title && (
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h2 className="font-sans text-sm font-medium">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-medium tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Table({ head, children, empty }: { head: React.ReactNode[]; children: React.ReactNode; empty?: string }) {
  const hasRows = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>{head.map((h, i) => <th key={i} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">
          {hasRows ? children : <tr><td colSpan={head.length} className="px-4 py-10 text-center text-muted-foreground">{empty ?? "Nothing here yet."}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export function Td({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <td className={cn("px-4 py-3 align-middle", className)}>{children}</td>;
}

export function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "good" | "warn" | "bad" | "info" }) {
  const tones = {
    neutral: "bg-secondary text-foreground",
    good: "bg-success/15 text-success",
    warn: "bg-brand-soft/30 text-brand",
    bad: "bg-destructive/10 text-destructive",
    info: "bg-[#5b7aa0]/15 text-[#34557d]",
  };
  return <span className={cn("inline-flex rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap", tones[tone])}>{children}</span>;
}

export function Pagination({ page, pageCount, href }: { page: number; pageCount: number; href: (p: number) => string }) {
  if (pageCount <= 1) return null;
  return (
    <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
      <span className="text-muted-foreground">Page {page} of {pageCount}</span>
      <div className="flex gap-2">
        {page > 1 && <Link href={href(page - 1)} className="rounded-md border border-border px-3 py-1.5 hover:bg-muted">Previous</Link>}
        {page < pageCount && <Link href={href(page + 1)} className="rounded-md border border-border px-3 py-1.5 hover:bg-muted">Next</Link>}
      </div>
    </nav>
  );
}

/** Builds hrefs preserving current search params. */
export function hrefWith(base: string, sp: Record<string, string | string[] | undefined>, patch: Record<string, string | number | null>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v) p.set(k, v);
  for (const [k, v] of Object.entries(patch)) if (v === null || v === "") p.delete(k); else p.set(k, String(v));
  return `${base}${p.size ? `?${p}` : ""}`;
}

export function RangeTabs({ base, range, sp }: { base: string; range: DateRange; sp: Record<string, string | string[] | undefined> }) {
  return (
    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1 text-xs">
      {(Object.keys(RANGE_LABELS) as (keyof typeof RANGE_LABELS)[]).filter((k) => k !== "custom").map((k) => (
        <Link key={k} href={hrefWith(base, sp, { range: k, from: null, to: null })} className={cn("rounded-md px-2.5 py-1.5", range.key === k ? "bg-foreground text-background" : "hover:bg-muted")}>
          {RANGE_LABELS[k]}
        </Link>
      ))}
      <form method="get" action={base} className="flex items-center gap-1 pl-1">
        <input type="hidden" name="range" value="custom" />
        <input type="date" name="from" aria-label="From" defaultValue={range.key === "custom" ? range.from.toISOString().slice(0, 10) : ""} className="h-7 rounded border border-border bg-background px-1" />
        <input type="date" name="to" aria-label="To" defaultValue={range.key === "custom" ? new Date(range.to.getTime() - 1).toISOString().slice(0, 10) : ""} className="h-7 rounded border border-border bg-background px-1" />
        <button type="submit" className={cn("rounded-md px-2.5 py-1.5", range.key === "custom" ? "bg-foreground text-background" : "hover:bg-muted")}>Apply</button>
      </form>
    </div>
  );
}

export function Field({ label, children, hint, className }: { label: string; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5 text-sm", className)}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export const inputCls = "h-9 rounded-md border border-input bg-background px-3 text-sm outline-none focus:border-ring";
export const textareaCls = "rounded-md border border-input bg-background p-3 text-sm outline-none focus:border-ring";
