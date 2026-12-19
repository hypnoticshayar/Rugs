import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { CatalogView, PageIntro } from "@/components/store/catalog-view";
import { Countdown } from "@/components/store/countdown";
import { RugImage } from "@/components/store/rug-image";

async function getCampaign(slug: string) {
  const now = new Date();
  return db.saleCampaign.findFirst({
    where: { slug, status: { in: ["ACTIVE", "SCHEDULED"] }, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    include: { discounts: { where: { active: true, deletedAt: null }, include: { products: true, categories: true } } },
  });
}

export async function generateMetadata({ params }: PageProps<"/sale/[slug]">): Promise<Metadata> {
  const c = await getCampaign((await params).slug);
  return c ? { title: c.name, description: c.description ?? c.headline ?? undefined } : { title: "Sale" };
}

export default async function SalePage({ params, searchParams }: PageProps<"/sale/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const campaign = await getCampaign(slug);
  if (!campaign) notFound();
  const storewide = campaign.discounts.some((d) => d.scope === "STOREWIDE");
  let ids: string[] | undefined;
  if (!storewide) {
    const productIds = campaign.discounts.flatMap((d) => d.products.map((p) => p.productId));
    const categoryIds = campaign.discounts.flatMap((d) => d.categories.map((c) => c.categoryId));
    const inCats = categoryIds.length ? await db.productCategory.findMany({ where: { categoryId: { in: categoryIds } }, select: { productId: true } }) : [];
    ids = [...new Set([...productIds, ...inCats.map((p) => p.productId)])];
  }
  return (
    <>
      {campaign.bannerImageUrl && (
        <div className="relative h-56 sm:h-72">
          <RugImage src={campaign.bannerImageUrl} alt="" fill priority sizes="100vw" />
          <div className="absolute inset-0 bg-foreground/20" />
        </div>
      )}
      <PageIntro eyebrow="Limited-time sale" title={campaign.headline ?? campaign.name} description={campaign.description}>
        {campaign.showCountdown && campaign.endsAt && <Countdown endsAt={campaign.endsAt.toISOString()} className="mt-8" />}
      </PageIntro>
      <Suspense>
        <CatalogView searchParams={sp} base={ids ? { ids } : {}} basePath={`/sale/${slug}`} />
      </Suspense>
    </>
  );
}
