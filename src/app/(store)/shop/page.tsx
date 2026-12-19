import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CatalogView, PageIntro } from "@/components/store/catalog-view";
import { getNavCategories } from "@/lib/catalog";

export async function generateMetadata({ searchParams }: PageProps<"/shop">): Promise<Metadata> {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : null;
  return {
    title: q ? `Search: ${q}` : "Shop Handmade Rugs",
    description: "Browse hand-tufted wool rugs: modern abstract, geometric, round, runner and irregular shapes. Ready-to-ship and made-to-order, shipped worldwide.",
    alternates: { canonical: "/shop" },
    robots: q ? { index: false } : undefined,
  };
}

export default async function ShopPage({ searchParams }: PageProps<"/shop">) {
  const sp = await searchParams;
  const categories = await getNavCategories();
  const q = typeof sp.q === "string" ? sp.q : null;
  return (
    <>
      <PageIntro eyebrow={q ? "Search results" : "The collection"} title={q ? `“${q}”` : "All rugs"} description={q ? null : "Every rug is hand-tufted, sheared and carved by artisans in India."}>
        <nav aria-label="Categories" className="mt-8 flex gap-2 overflow-x-auto pb-2">
          {categories.map((c) => (
            <Link key={c.id} href={`/collections/${c.slug}`} className="shrink-0 border border-border px-4 py-2 text-xs tracking-wide hover:border-foreground">
              {c.name}
            </Link>
          ))}
        </nav>
      </PageIntro>
      <Suspense>
        <CatalogView searchParams={sp} basePath="/shop" />
      </Suspense>
    </>
  );
}
