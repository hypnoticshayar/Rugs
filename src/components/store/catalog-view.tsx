import Link from "next/link";
import { getFacets, listProducts, parseFilters, SORTS, type CatalogFilters } from "@/lib/catalog";
import { getCurrencyContext } from "@/lib/currency";
import { toCardData } from "@/lib/card-data";
import { getSavedProductIds } from "@/lib/wishlist";
import { ProductCard } from "@/components/store/product-card";
import { ActiveFilters, ShopFilters, SortAndView } from "@/components/store/shop-filters";
import { cn } from "@/lib/utils";

type SP = Record<string, string | string[] | undefined>;

export async function CatalogView({ searchParams, base, basePath }: { searchParams: SP; base?: Partial<CatalogFilters>; basePath: string }) {
  const ctx = await getCurrencyContext();
  const filters = { ...parseFilters(searchParams, ctx.rate), ...base };
  const [result, facets, saved] = await Promise.all([listProducts(filters), getFacets(), getSavedProductIds()]);
  const view = searchParams.view === "list" ? "list" : "grid";
  const cards = result.products.map((p) => toCardData(p, ctx, saved));

  const pageHref = (page: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) if (v && k !== "page") sp.set(k, Array.isArray(v) ? v[0] : v);
    if (page > 1) sp.set("page", String(page));
    return `${basePath}${sp.size ? `?${sp}` : ""}`;
  };

  return (
    <div className="container-page grid gap-10 pb-10 lg:grid-cols-[240px_1fr]">
      <ShopFilters facets={facets} currency={ctx.code} />
      <div>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div className="lg:hidden" />
          <SortAndView sorts={SORTS} total={result.total} />
        </div>
        <div className="mb-6"><ActiveFilters /></div>
        {cards.length === 0 ? (
          <div className="py-24 text-center">
            <p className="font-display text-3xl">No rugs match these filters</p>
            <p className="mt-3 text-sm text-muted-foreground">Try removing a filter, or tell us what you&apos;re looking for — we can make it.</p>
            <div className="mt-8 flex justify-center gap-3">
              <Link href={basePath} className="border border-foreground px-6 py-3 text-xs tracking-[0.18em] uppercase">Clear filters</Link>
              <Link href="/custom-rugs" className="bg-foreground px-6 py-3 text-xs tracking-[0.18em] text-background uppercase">Request a custom rug</Link>
            </div>
          </div>
        ) : view === "list" ? (
          <div className="space-y-6">{cards.map((c) => <ProductCard key={c.id} data={c} layout="list" />)}</div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3">
            {cards.map((c, i) => <ProductCard key={c.id} data={c} priority={i < 3} />)}
          </div>
        )}
        {result.pageCount > 1 && (
          <nav aria-label="Pagination" className="mt-16 flex items-center justify-center gap-1">
            {result.page > 1 && <Link href={pageHref(result.page - 1)} className="px-3 py-2 text-sm hover:text-brand" rel="prev">Previous</Link>}
            {Array.from({ length: result.pageCount }, (_, i) => i + 1).map((p) => (
              <Link key={p} href={pageHref(p)} aria-current={p === result.page ? "page" : undefined} className={cn("flex size-10 items-center justify-center text-sm", p === result.page ? "bg-foreground text-background" : "hover:bg-muted")}>
                {p}
              </Link>
            ))}
            {result.page < result.pageCount && <Link href={pageHref(result.page + 1)} className="px-3 py-2 text-sm hover:text-brand" rel="next">Next</Link>}
          </nav>
        )}
      </div>
    </div>
  );
}

export function PageIntro({ eyebrow, title, description, children }: { eyebrow?: string; title: string; description?: string | null; children?: React.ReactNode }) {
  return (
    <div className="container-page pt-12 pb-10 lg:pt-16">
      {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
      <h1 className="text-4xl sm:text-5xl">{title}</h1>
      {description && <p className="mt-4 max-w-2xl text-[15px] leading-7 text-muted-foreground">{description}</p>}
      {children}
    </div>
  );
}
