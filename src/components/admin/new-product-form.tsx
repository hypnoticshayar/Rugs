"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  Check, ChevronDown, CircleDollarSign, ImageIcon, Info, Layers, Loader2, Package, Search, Sparkles, Tags, Truck, Type,
  type LucideIcon,
} from "lucide-react";
import { saveProduct } from "@/app/actions/admin/products";
import { NewProductPhotos } from "@/components/admin/new-product-photos";
import { NewProductSizes } from "@/components/admin/new-product-sizes";
import { COLOR_SWATCHES, ROOMS, RUG_COLORS, RUG_MATERIALS, RUG_SHAPES, RUG_STYLES } from "@/lib/constants";
import { cn, slugify } from "@/lib/utils";

type Category = { id: string; name: string; parentId: string | null };
type Profile = { id: string; name: string; isDefault: boolean };

const input = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";
const textarea = "w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm leading-6 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";

function Section({ id, step, icon: Icon, title, description, children }: { id: string; step?: number; icon: LucideIcon; title: string; description: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(11,59,60,0.04)]">
      <header className="flex items-start gap-4 border-b border-border px-6 py-5">
        <span className="relative flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
          <Icon className="size-5" strokeWidth={1.75} />
          {step && <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-[10px] font-semibold text-background">{step}</span>}
        </span>
        <div>
          <h2 className="font-sans text-base font-semibold">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        </div>
      </header>
      <div className="p-6">{children}</div>
    </section>
  );
}

function Label({ children, htmlFor, required, optional, counter }: { children: React.ReactNode; htmlFor?: string; required?: boolean; optional?: boolean; counter?: string }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {children}
        {required && <span className="text-destructive"> *</span>}
        {optional && <span className="ml-1 text-xs font-normal text-muted-foreground">optional</span>}
      </label>
      {counter && <span className="text-xs text-muted-foreground tabular-nums">{counter}</span>}
    </div>
  );
}

const Hint = ({ children }: { children: React.ReactNode }) => <p className="mt-1.5 text-xs text-muted-foreground">{children}</p>;

/** Tap-to-select chip backed by a real radio/checkbox, so it submits with the form. */
function Chip({ type, name, value, children, defaultChecked }: { type: "radio" | "checkbox"; name: string; value: string; children: React.ReactNode; defaultChecked?: boolean }) {
  return (
    <label className="cursor-pointer">
      <input type={type} name={name} value={value} defaultChecked={defaultChecked} className="peer sr-only" />
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-sm transition peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40 hover:border-brand/60">
        {children}
      </span>
    </label>
  );
}

function Toggle({ name, title, help }: { name: string; title: string; help: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2.5">
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{help}</span>
      </span>
      <input type="checkbox" name={name} className="peer sr-only" />
      <span className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full bg-muted transition peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
    </label>
  );
}

export function NewProductForm({ categories, profiles, baseCurrency }: { categories: Category[]; profiles: Profile[]; baseCurrency: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [submitting, setSubmitting] = useState<"DRAFT" | "ACTIVE" | null>(null);
  const [error, setError] = useState<{ message: string; fields: Record<string, string> } | null>(null);

  // Live state for previews and the checklist.
  const [title, setTitle] = useState("");
  const [sku, setSku] = useState("");
  const [skuTouched, setSkuTouched] = useState(false);
  const [slug, setSlug] = useState("");
  const [shortDesc, setShortDesc] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDesc, setSeoDesc] = useState("");
  const [availability, setAvailability] = useState<"MADE_TO_ORDER" | "READY_TO_SHIP">("MADE_TO_ORDER");
  const [weight, setWeight] = useState("");
  const [catCount, setCatCount] = useState(0);
  const [photoCount, setPhotoCount] = useState(0);
  const [sizes, setSizes] = useState<{ size: string; price: string }[]>([]);
  const onPhotos = useCallback((n: number) => setPhotoCount(n), []);
  const onSizes = useCallback((rows: { size: string; price: string }[]) => setSizes(rows), []);

  const autoSku = useMemo(() => {
    const words = slugify(title).split("-").filter(Boolean).slice(0, 3).join("-").toUpperCase();
    return words ? `TTR-${words}`.slice(0, 40) : "";
  }, [title]);
  const effectiveSku = skuTouched ? sku : autoSku;
  const effectiveSlug = slug || slugify(title);
  const validSizes = sizes.filter((s) => s.size.trim() && Number(s.price) > 0).length;

  const checklist = [
    { label: "Rug name", done: title.trim().length >= 2, href: "#basics" },
    { label: "At least one photo", done: photoCount > 0, href: "#photos" },
    { label: "A size with a price", done: validSizes > 0, href: "#sizes" },
    { label: "Shipping weight", done: Number(weight) > 0, href: "#shipping" },
    { label: "A collection", done: catCount > 0, href: "#organize" },
  ];
  const readyCount = checklist.filter((c) => c.done).length;
  const ready = readyCount === checklist.length;

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const status = (submitter?.value === "ACTIVE" ? "ACTIVE" : "DRAFT") as "DRAFT" | "ACTIVE";
    if (status === "ACTIVE" && photoCount === 0 && !window.confirm("This rug has no photos yet. Customers will see a plain placeholder. Publish anyway?")) return;
    const fd = new FormData(e.currentTarget);
    fd.set("status", status);
    fd.set("sku", effectiveSku);
    setSubmitting(status);
    start(async () => {
      const res = await saveProduct(fd);
      setSubmitting(null);
      if (!res.ok) {
        setError({ message: res.error, fields: res.fieldErrors ?? {} });
        toast.error(res.error);
        return;
      }
      setError(null);
      toast.success(status === "ACTIVE" ? "Rug published" : "Draft saved");
      if (res.data?.redirect) router.push(res.data.redirect);
    });
  }

  const roots = categories.filter((c) => !c.parentId);
  const childrenOf = (id: string) => categories.filter((c) => c.parentId === id);
  const url = `/products/${effectiveSlug || "your-rug"}`;

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      onChange={(e) => {
        const t = e.target as unknown as HTMLInputElement;
        if (t.name === "categories[]") setCatCount(formRef.current?.querySelectorAll('input[name="categories[]"]:checked').length ?? 0);
      }}
      className="pb-4"
    >
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* ── Main column ─────────────────────────────── */}
        <div className="space-y-6">
          <Section id="basics" step={1} icon={Type} title="The basics" description="What is this rug called, and how would you describe it to a customer?">
            <div className="space-y-5">
              <div>
                <Label htmlFor="title" required>Rug name</Label>
                <input id="title" name="title" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Terra Dune Abstract Wool Rug" className={cn(input, "h-12 text-base")} />
                {effectiveSlug && <Hint>Web address: <span className="font-mono text-foreground/80">{url}</span></Hint>}
              </div>
              <div>
                <Label htmlFor="shortDescription" optional counter={`${shortDesc.length}/400`}>One-line summary</Label>
                <input id="shortDescription" name="shortDescription" maxLength={400} value={shortDesc} onChange={(e) => setShortDesc(e.target.value)} placeholder="e.g. Hand-tufted in soft New Zealand wool with sculpted, carved waves." className={input} />
                <Hint>Shown under the name in the shop and on the product page.</Hint>
              </div>
              <div>
                <Label htmlFor="description" optional>Full description</Label>
                <textarea id="description" name="description" rows={7} placeholder={"Tell the story of this rug: the design, how it feels underfoot, and the spaces it suits.\n\nTip: leave a blank line between paragraphs."} className={textarea} />
                <Hint>Use **bold** for emphasis and start a line with “- ” for a bullet list.</Hint>
              </div>
            </div>
          </Section>

          <Section id="photos" step={2} icon={ImageIcon} title="Photos" description="Real photos of this rug. The first photo is the one customers see in the shop.">
            <NewProductPhotos onChange={onPhotos} />
          </Section>

          <Section id="sizes" step={3} icon={CircleDollarSign} title="Sizes & prices" description={`Each size can have its own price (in ${baseCurrency}) and stock.`}>
            <NewProductSizes baseCurrency={baseCurrency} onChange={onSizes} />
          </Section>

          <Section id="details" step={4} icon={Layers} title="Rug details" description="These power the shop filters, so customers can find this rug. Tap to select.">
            <div className="space-y-6">
              <div>
                <Label>Shape</Label>
                <div className="flex flex-wrap gap-2">{RUG_SHAPES.map((s) => <Chip key={s} type="radio" name="shape" value={s}>{s}</Chip>)}</div>
              </div>
              <div>
                <Label>Style</Label>
                <div className="flex flex-wrap gap-2">{RUG_STYLES.map((s) => <Chip key={s} type="radio" name="style" value={s}>{s}</Chip>)}</div>
              </div>
              <div>
                <Label>Colours <span className="text-xs font-normal text-muted-foreground">(pick all that apply)</span></Label>
                <div className="flex flex-wrap gap-2">
                  {RUG_COLORS.map((c) => (
                    <Chip key={c} type="checkbox" name="colors[]" value={c}>
                      <span className="size-3.5 rounded-full border border-black/10" style={{ background: COLOR_SWATCHES[c] ?? "#ccc" }} />
                      {c}
                    </Chip>
                  ))}
                </div>
              </div>
              <div>
                <Label>Rooms it suits</Label>
                <div className="flex flex-wrap gap-2">{ROOMS.map((r) => <Chip key={r} type="checkbox" name="rooms[]" value={r}>{r}</Chip>)}</div>
              </div>
              <div className="grid gap-5 sm:grid-cols-3">
                <div>
                  <Label htmlFor="material">Material</Label>
                  <input id="material" name="material" list="materials" placeholder="e.g. New Zealand Wool" className={input} />
                  <datalist id="materials">{RUG_MATERIALS.map((m) => <option key={m} value={m} />)}</datalist>
                </div>
                <div>
                  <Label htmlFor="pileHeight" optional>Pile height</Label>
                  <input id="pileHeight" name="pileHeight" placeholder="e.g. 12–15 mm" className={input} />
                </div>
                <div>
                  <Label htmlFor="backing" optional>Backing</Label>
                  <input id="backing" name="backing" placeholder="e.g. Cotton canvas" className={input} />
                </div>
              </div>

              <details className="group rounded-lg border border-border">
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium">
                  More details <span className="text-xs font-normal text-muted-foreground">care, craftsmanship, specifications</span>
                  <ChevronDown className="size-4 transition group-open:rotate-180" />
                </summary>
                <div className="grid gap-5 border-t border-border p-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="craftsmanship" optional>Craftsmanship notes</Label>
                    <textarea id="craftsmanship" name="craftsmanship" rows={3} placeholder="e.g. Hand-tufted and hand-carved; about 3 weeks on the frame." className={textarea} />
                  </div>
                  <div>
                    <Label htmlFor="careInstructions" optional>Care instructions</Label>
                    <textarea id="careInstructions" name="careInstructions" rows={3} placeholder="e.g. Vacuum without beater bar; spot clean; professional wash." className={textarea} />
                  </div>
                  <div>
                    <Label htmlFor="specifications" optional>Specifications</Label>
                    <textarea id="specifications" name="specifications" rows={3} placeholder={"Knots: Hand-tufted\nOrigin: India"} className={textarea} />
                    <Hint>One per line, as “Label: value”.</Hint>
                  </div>
                  <div>
                    <Label htmlFor="dimensions" optional>Size summary</Label>
                    <input id="dimensions" name="dimensions" placeholder="e.g. 3x5 ft to 9x12 ft" className={input} />
                    <Hint>If blank, the product page lists all sizes.</Hint>
                  </div>
                </div>
              </details>
            </div>
          </Section>

          <Section id="shipping" step={5} icon={Truck} title="Production & shipping" description="How this rug is made and sent, so delivery estimates and shipping costs are right.">
            <div className="space-y-5">
              <div>
                <Label>How is it sold?</Label>
                <input type="hidden" name="availability" value={availability} />
                <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Availability">
                  {(
                    [
                      ["MADE_TO_ORDER", "Made to order", "Tufted after the customer orders. Stock isn't tracked."],
                      ["READY_TO_SHIP", "Ready to ship", "Already made. Stock is tracked and ships in days."],
                    ] as const
                  ).map(([v, t, h]) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={availability === v}
                      onClick={() => setAvailability(v)}
                      className={cn("flex items-start gap-3 rounded-lg border p-4 text-left transition", availability === v ? "border-brand bg-brand/5 ring-2 ring-brand/15" : "border-border hover:border-brand/50")}
                    >
                      <span className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border", availability === v ? "border-brand bg-brand" : "border-input")}>
                        {availability === v && <span className="size-1.5 rounded-full bg-white" />}
                      </span>
                      <span>
                        <span className="block text-sm font-medium">{t}</span>
                        <span className="block text-xs text-muted-foreground">{h}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-5 sm:grid-cols-3">
                <div>
                  <Label htmlFor="productionDays">{availability === "MADE_TO_ORDER" ? "Making time" : "Dispatch time"}</Label>
                  <div className="relative">
                    <input id="productionDays" name="productionDays" type="number" min={0} max={365} defaultValue={availability === "MADE_TO_ORDER" ? 21 : 3} key={availability} className={cn(input, "pr-24")} />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">business days</span>
                  </div>
                </div>
                <div>
                  <Label htmlFor="weightKg" required>Shipping weight</Label>
                  <div className="relative">
                    <input id="weightKg" name="weightKg" required inputMode="decimal" pattern="\d{1,6}(\.\d{1,2})?" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="e.g. 8.5" className={cn(input, "pr-10")} />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">kg</span>
                  </div>
                  <Hint>Packed weight of the most common size.</Hint>
                </div>
                <div>
                  <Label htmlFor="shippingProfileId">Shipping profile</Label>
                  <select id="shippingProfileId" name="shippingProfileId" defaultValue={profiles.find((p) => p.isDefault)?.id ?? ""} className={input}>
                    <option value="">Default</option>
                    {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
              </div>
            </div>
          </Section>

          <Section id="seo" icon={Search} title="Google listing" description="Optional. We fill this from the name and summary if you leave it empty.">
            <div className="mb-5 rounded-lg border border-border bg-background p-4">
              <p className="text-xs text-muted-foreground">Preview</p>
              <p className="mt-1 truncate text-xs text-success">truetuftedrugs.com{url}</p>
              <p className="mt-0.5 truncate text-lg text-[#1a0dab]">{seoTitle || title || "Your rug name"} | TrueTuftedRugs</p>
              <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{seoDesc || shortDesc || "Your one-line summary appears here."}</p>
            </div>
            <div className="grid gap-5">
              <div>
                <Label htmlFor="seoTitle" optional counter={`${seoTitle.length}/60`}>Page title</Label>
                <input id="seoTitle" name="seoTitle" maxLength={160} value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} className={input} />
              </div>
              <div>
                <Label htmlFor="seoDescription" optional counter={`${seoDesc.length}/155`}>Description</Label>
                <textarea id="seoDescription" name="seoDescription" maxLength={320} rows={2} value={seoDesc} onChange={(e) => setSeoDesc(e.target.value)} className={textarea} />
              </div>
              <div>
                <Label htmlFor="slug" optional>Web address</Label>
                <div className="flex items-center rounded-lg border border-input bg-background focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
                  <span className="pl-3 text-sm text-muted-foreground">/products/</span>
                  <input id="slug" name="slug" value={slug} onChange={(e) => setSlug(slugify(e.target.value))} placeholder={slugify(title) || "your-rug"} className="h-10 min-w-0 flex-1 bg-transparent pr-3 text-sm outline-none" />
                </div>
              </div>
            </div>
          </Section>
        </div>

        {/* ── Sidebar ─────────────────────────────────── */}
        <aside className="space-y-6 xl:sticky xl:top-24 xl:self-start">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-sans text-sm font-semibold">Ready to publish?</h2>
              <span className="text-xs text-muted-foreground tabular-nums">{readyCount}/{checklist.length}</span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full transition-all", ready ? "bg-success" : "bg-brand")} style={{ width: `${(readyCount / checklist.length) * 100}%` }} />
            </div>
            <ul className="mt-4 space-y-2.5 text-sm">
              {checklist.map((c) => (
                <li key={c.label}>
                  <a href={c.href} className="flex items-center gap-2.5 hover:text-brand">
                    <span className={cn("flex size-5 items-center justify-center rounded-full", c.done ? "bg-success text-white" : "border border-input")}>{c.done && <Check className="size-3" strokeWidth={3} />}</span>
                    <span className={cn(c.done && "text-muted-foreground")}>{c.label}</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-4 flex gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
              <Info className="mt-px size-3.5 shrink-0" />
              Not finished? Save as a draft. It stays hidden from customers until you publish.
            </p>
          </div>

          <div id="organize" className="scroll-mt-24 rounded-xl border border-border bg-card p-5">
            <h2 className="flex items-center gap-2 font-sans text-sm font-semibold"><Package className="size-4 text-brand" /> Collections</h2>
            <p className="mt-1 text-xs text-muted-foreground">Where this rug appears in the shop menu.</p>
            <div className="mt-3 max-h-64 space-y-1 overflow-y-auto pr-1">
              {roots.map((c) => (
                <div key={c.id}>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60">
                    <input type="checkbox" name="categories[]" value={c.id} className="size-4 accent-[var(--brand)]" /> {c.name}
                  </label>
                  {childrenOf(c.id).map((ch) => (
                    <label key={ch.id} className="ml-6 flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60">
                      <input type="checkbox" name="categories[]" value={ch.id} className="size-4 accent-[var(--brand)]" /> {ch.name}
                    </label>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="flex items-center gap-2 font-sans text-sm font-semibold"><Sparkles className="size-4 text-brand" /> Highlight on the store</h2>
            <div className="mt-2 divide-y divide-border">
              <Toggle name="featured" title="Featured" help="Show in featured spots" />
              <Toggle name="bestSeller" title="Best seller" help="Adds a Best seller badge" />
              <Toggle name="newArrival" title="New arrival" help="Adds a New badge" />
              <Toggle name="allowCustomSize" title="Offer custom sizes" help="Customers can request any size" />
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="flex items-center gap-2 font-sans text-sm font-semibold"><Tags className="size-4 text-brand" /> Tags & code</h2>
            <div className="mt-3 space-y-4">
              <div>
                <Label htmlFor="tags" optional>Search tags</Label>
                <input id="tags" name="tags" placeholder="e.g. wool, carved, living room" className={input} />
                <Hint>Comma separated. Helps the site search.</Hint>
              </div>
              <div>
                <Label htmlFor="sku" required>Product code (SKU)</Label>
                <input
                  id="sku"
                  required
                  pattern="[A-Za-z0-9._\-]{2,64}"
                  title="Letters, numbers, dots and dashes"
                  value={effectiveSku}
                  onChange={(e) => { setSkuTouched(true); setSku(e.target.value.toUpperCase()); }}
                  placeholder="TTR-…"
                  className={cn(input, "font-mono")}
                />
                <Hint>{skuTouched ? "Your own code." : "Made from the name. You can change it."}</Hint>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {error && (
        <div role="alert" className="mt-6 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <p className="font-medium">{error.message}</p>
          {Object.keys(error.fields).length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-xs">{Object.entries(error.fields).map(([k, v]) => <li key={k}>{k}: {v}</li>)}</ul>
          )}
        </div>
      )}

      {/* Sticky save bar */}
      <div className="sticky bottom-0 z-20 -mx-4 mt-6 -mb-4 border-t border-border bg-background/90 px-4 py-3 backdrop-blur lg:-mx-8 lg:-mb-8 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {ready ? <span className="text-success">Everything&apos;s ready. Publish when you like.</span> : `${checklist.length - readyCount} thing${checklist.length - readyCount === 1 ? "" : "s"} left before publishing`}
          </p>
          <div className="flex gap-2">
            <button type="submit" value="DRAFT" disabled={pending} className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium hover:border-brand disabled:opacity-60">
              {submitting === "DRAFT" && <Loader2 className="size-4 animate-spin" />} Save as draft
            </button>
            <button type="submit" value="ACTIVE" disabled={pending} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60">
              {submitting === "ACTIVE" && <Loader2 className="size-4 animate-spin" />} Publish rug
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
