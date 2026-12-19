import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { CatalogView, PageIntro } from "@/components/store/catalog-view";
import { JsonLd, breadcrumbLd } from "@/components/shared/json-ld";

async function getCategory(slug: string) {
  return db.category.findFirst({
    where: { slug, deletedAt: null, published: true },
    include: { parent: true, children: { where: { deletedAt: null, published: true }, orderBy: { sortOrder: "asc" } } },
  });
}

export async function generateMetadata({ params }: PageProps<"/collections/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = await getCategory(slug);
  if (!c) return {};
  return {
    title: c.seoTitle ?? c.name,
    description: c.seoDescription ?? c.description ?? `Shop ${c.name} — handmade hand-tufted rugs from TrueTuftedRugs.`,
    alternates: { canonical: `/collections/${c.slug}` },
    openGraph: { images: c.imageUrl && !c.imageUrl.endsWith(".svg") ? [c.imageUrl] : undefined },
  };
}

export default async function CollectionPage({ params, searchParams }: PageProps<"/collections/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const c = await getCategory(slug);
  if (!c) notFound();
  const crumbs = [{ name: "Home", path: "/" }, { name: "Shop", path: "/shop" }, ...(c.parent ? [{ name: c.parent.name, path: `/collections/${c.parent.slug}` }] : []), { name: c.name, path: `/collections/${c.slug}` }];
  return (
    <>
      <JsonLd data={breadcrumbLd(crumbs)} />
      <PageIntro eyebrow="Collection" title={c.name} description={c.description}>
        {c.children.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {c.children.map((ch) => (
              <Link key={ch.id} href={`/collections/${ch.slug}`} className="border border-border px-4 py-2 text-xs hover:border-foreground">{ch.name}</Link>
            ))}
          </div>
        )}
      </PageIntro>
      <Suspense>
        <CatalogView searchParams={sp} base={{ category: c.slug }} basePath={`/collections/${c.slug}`} />
      </Suspense>
    </>
  );
}
