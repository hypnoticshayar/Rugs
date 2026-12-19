"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { COLOR_SWATCHES } from "@/lib/constants";
import { cn } from "@/lib/utils";

type Facet = { value: string; count: number };
export interface FacetData {
  shapes: Facet[];
  colors: Facet[];
  materials: Facet[];
  sizes: Facet[];
  rooms: Facet[];
  styles: Facet[];
}

const GROUPS: { key: keyof FacetData; param: string; label: string }[] = [
  { key: "shapes", param: "shape", label: "Shape" },
  { key: "colors", param: "color", label: "Colour" },
  { key: "sizes", param: "size", label: "Size" },
  { key: "materials", param: "material", label: "Material" },
  { key: "rooms", param: "room", label: "Room" },
  { key: "styles", param: "style", label: "Style" },
];

function useFilterNav() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const update = (mutate: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(params.toString());
    mutate(next);
    next.delete("page");
    start(() => router.push(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };
  return { params, update, pending };
}

function FilterBody({ facets, currency }: { facets: FacetData; currency: string }) {
  const { params, update, pending } = useFilterNav();
  const selected = (param: string) => (params.get(param) ?? "").split(",").filter(Boolean);
  const toggle = (param: string, value: string) =>
    update((p) => {
      const cur = new Set(selected(param));
      if (cur.has(value)) cur.delete(value);
      else cur.add(value);
      if (cur.size) p.set(param, [...cur].join(","));
      else p.delete(param);
    });
  const [min, setMin] = useState(params.get("min") ?? "");
  const [max, setMax] = useState(params.get("max") ?? "");

  return (
    <div className={cn("transition-opacity", pending && "opacity-60")}>
      <div className="space-y-3 border-b border-border pb-6">
        <label className="flex cursor-pointer items-center justify-between text-sm">
          On sale
          <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={params.get("sale") === "1"} onChange={() => update((p) => (p.get("sale") === "1" ? p.delete("sale") : p.set("sale", "1")))} />
        </label>
        <div className="flex gap-2 text-xs">
          {[
            ["", "All"],
            ["ready", "Ready to ship"],
            ["made", "Made to order"],
          ].map(([v, l]) => (
            <button
              key={l}
              type="button"
              onClick={() => update((p) => (v ? p.set("availability", v) : p.delete("availability")))}
              className={cn("border px-2.5 py-1.5", (params.get("availability") ?? "") === v ? "border-foreground bg-foreground text-background" : "border-border hover:border-foreground")}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <Accordion type="multiple" defaultValue={["shapes", "colors", "sizes", "price"]}>
        {GROUPS.filter((g) => facets[g.key].length > 0).map((g) => (
          <AccordionItem key={g.key} value={g.key}>
            <AccordionTrigger className="text-xs tracking-[0.15em] uppercase hover:no-underline">{g.label}</AccordionTrigger>
            <AccordionContent>
              {g.key === "colors" ? (
                <div className="flex flex-wrap gap-2.5">
                  {facets.colors.map((f) => {
                    const on = selected(g.param).includes(f.value);
                    return (
                      <button key={f.value} type="button" onClick={() => toggle(g.param, f.value)} aria-pressed={on} title={`${f.value} (${f.count})`} className="flex flex-col items-center gap-1">
                        <span className={cn("size-8 rounded-full border border-border", on && "ring-2 ring-foreground ring-offset-2 ring-offset-background")} style={{ background: COLOR_SWATCHES[f.value] ?? "#ccc" }} />
                        <span className="text-[10px] text-muted-foreground">{f.value}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <ul className="space-y-2">
                  {facets[g.key].map((f) => (
                    <li key={f.value}>
                      <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                        <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={selected(g.param).includes(f.value)} onChange={() => toggle(g.param, f.value)} />
                        <span className="flex-1">{f.value}</span>
                        <span className="text-xs text-muted-foreground">{f.count}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </AccordionContent>
          </AccordionItem>
        ))}
        <AccordionItem value="price">
          <AccordionTrigger className="text-xs tracking-[0.15em] uppercase hover:no-underline">Price ({currency})</AccordionTrigger>
          <AccordionContent>
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                update((p) => {
                  if (min) p.set("min", min); else p.delete("min");
                  if (max) p.set("max", max); else p.delete("max");
                });
              }}
            >
              <input inputMode="numeric" aria-label="Minimum price" placeholder="Min" value={min} onChange={(e) => setMin(e.target.value.replace(/[^0-9]/g, ""))} className="h-9 w-full border border-input bg-card px-2 text-sm" />
              <span className="text-muted-foreground">–</span>
              <input inputMode="numeric" aria-label="Maximum price" placeholder="Max" value={max} onChange={(e) => setMax(e.target.value.replace(/[^0-9]/g, ""))} className="h-9 w-full border border-input bg-card px-2 text-sm" />
              <button type="submit" className="h-9 border border-foreground px-3 text-xs uppercase">Go</button>
            </form>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}

export function ShopFilters({ facets, currency }: { facets: FacetData; currency: string }) {
  return (
    <>
      <aside className="hidden lg:block" aria-label="Filters">
        <FilterBody facets={facets} currency={currency} />
      </aside>
      <Sheet>
        <SheetTrigger asChild>
          <button type="button" className="inline-flex h-10 items-center gap-2 border border-border px-4 text-xs tracking-[0.15em] uppercase lg:hidden">
            <SlidersHorizontal className="size-3.5" /> Filters
          </button>
        </SheetTrigger>
        <SheetContent side="left" className="w-[88vw] max-w-sm overflow-y-auto bg-background p-6">
          <SheetHeader className="p-0 pb-4">
            <SheetTitle className="font-display text-2xl font-normal">Filters</SheetTitle>
          </SheetHeader>
          <FilterBody facets={facets} currency={currency} />
        </SheetContent>
      </Sheet>
    </>
  );
}

export function ActiveFilters() {
  const { params, update } = useFilterNav();
  const chips: { param: string; value: string; label: string }[] = [];
  for (const param of ["shape", "color", "size", "material", "room", "style"]) {
    for (const v of (params.get(param) ?? "").split(",").filter(Boolean)) chips.push({ param, value: v, label: v });
  }
  if (params.get("sale") === "1") chips.push({ param: "sale", value: "1", label: "On sale" });
  if (params.get("availability")) chips.push({ param: "availability", value: params.get("availability")!, label: params.get("availability") === "ready" ? "Ready to ship" : "Made to order" });
  if (params.get("min") || params.get("max")) chips.push({ param: "price", value: "", label: `Price ${params.get("min") ?? "0"}–${params.get("max") ?? "∞"}` });
  if (params.get("q")) chips.push({ param: "q", value: params.get("q")!, label: `“${params.get("q")}”` });
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <button
          key={`${c.param}-${c.value}`}
          type="button"
          onClick={() =>
            update((p) => {
              if (c.param === "price") { p.delete("min"); p.delete("max"); return; }
              const rest = (p.get(c.param) ?? "").split(",").filter((v) => v && v !== c.value);
              if (rest.length && !["sale", "availability", "q"].includes(c.param)) p.set(c.param, rest.join(","));
              else p.delete(c.param);
            })
          }
          className="inline-flex items-center gap-1.5 border border-border bg-card px-3 py-1.5 text-xs hover:border-foreground"
        >
          {c.label} <X className="size-3" />
        </button>
      ))}
      <button type="button" className="text-xs underline underline-offset-4" onClick={() => update((p) => { for (const k of [...p.keys()]) if (k !== "sort" && k !== "view") p.delete(k); })}>
        Clear all
      </button>
    </div>
  );
}

export function SortAndView({ sorts, total }: { sorts: Record<string, string>; total: number }) {
  const { params, update } = useFilterNav();
  const view = params.get("view") === "list" ? "list" : "grid";
  return (
    <div className="flex items-center gap-4">
      <p className="hidden text-sm text-muted-foreground sm:block">{total} {total === 1 ? "rug" : "rugs"}</p>
      <label className="flex items-center gap-2 text-sm">
        <span className="sr-only sm:not-sr-only sm:text-muted-foreground">Sort</span>
        <select value={params.get("sort") ?? "featured"} onChange={(e) => update((p) => p.set("sort", e.target.value))} className="h-10 cursor-pointer border border-border bg-card px-3 text-sm">
          {Object.entries(sorts).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <div className="hidden border border-border sm:flex" role="group" aria-label="Layout">
        {(["grid", "list"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => update((p) => (v === "grid" ? p.delete("view") : p.set("view", v)))} className={cn("h-10 px-3 text-xs uppercase", view === v && "bg-foreground text-background")}>
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}
