import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Star } from "lucide-react";
import { db } from "@/lib/db";
import { cardPricing, getActiveDiscounts, productCardInclude, publishedWhere } from "@/lib/catalog";
import { getCurrencyContext, displayPrice } from "@/lib/currency";
import { toCardData } from "@/lib/card-data";
import { getSavedProductIds } from "@/lib/wishlist";
import { calculatePricing, salePercent } from "@/lib/pricing/engine";
import { availableQuantity } from "@/lib/inventory";
import { toCents } from "@/lib/money";
import { estimateDelivery, findZone } from "@/lib/shipping";
import { COUNTRY_COOKIE } from "@/lib/cart";
import { countryName } from "@/lib/countries";
import { getCurrentUser } from "@/lib/session";
import { absoluteUrl, formatDate } from "@/lib/utils";
import { ProductGallery } from "@/components/store/product-gallery";
import { ProductPurchase, type PurchaseVariant } from "@/components/store/product-purchase";
import { ProductCard } from "@/components/store/product-card";
import { RecentlyViewed } from "@/components/store/recently-viewed";
import { ReviewForm } from "@/components/store/review-form";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { JsonLd, breadcrumbLd } from "@/components/shared/json-ld";

async function getProduct(slug: string) {
  return db.product.findFirst({
    where: { slug, ...publishedWhere },
    include: {
      images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
      variants: { where: { active: true }, orderBy: { sortOrder: "asc" }, include: { inventory: true } },
      categories: { include: { category: true } },
      tags: true,
    },
  });
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return { title: "Rug not found" };
  const image = p.images.find((i) => !i.url.endsWith(".svg"))?.url;
  return {
    title: p.seoTitle ?? p.title,
    description: p.seoDescription ?? p.shortDescription ?? undefined,
    alternates: { canonical: `/products/${p.slug}` },
    openGraph: { type: "website", title: p.title, description: p.shortDescription ?? undefined, images: image ? [{ url: image }] : undefined },
  };
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const [ctx, saved, discounts, user, reviews, jar] = await Promise.all([
    getCurrencyContext(),
    getSavedProductIds(),
    getActiveDiscounts(),
    getCurrentUser(),
    db.productReview.findMany({ where: { productId: product.id, status: "APPROVED" }, orderBy: { createdAt: "desc" }, take: 20 }),
    cookies(),
  ]);
  const categoryIds = product.categories.map((c) => c.categoryId);
  const publicDiscounts = discounts.filter((d) => d.customerEligibility === "ALL" && d.valueType !== "BUY_X_GET_Y" && d.minSubtotal == null);

  const variants: PurchaseVariant[] = product.variants.map((v) => {
    const unit = toCents(v.price);
    const priced = calculatePricing({
      lines: [{ key: v.id, productId: product.id, variantId: v.id, categoryIds, unitPrice: unit, quantity: 1 }],
      discounts: publicDiscounts,
      customer: { isRegistered: false, isFirstOrder: false },
    });
    const compare = v.compareAtPrice ? toCents(v.compareAtPrice) : null;
    const reference = priced.total < unit ? Math.max(unit, compare ?? 0) : compare;
    const avail = availableQuantity(v.inventory);
    return {
      id: v.id,
      name: v.name,
      size: v.size,
      color: v.color,
      sku: v.sku,
      priceText: displayPrice(priced.total, ctx),
      compareText: reference && reference > priced.total ? displayPrice(reference, ctx) : null,
      percent: salePercent(priced.total, reference),
      discountName: priced.appliedDiscounts[0]?.name ?? null,
      available: Number.isFinite(avail) ? avail : null,
    };
  });

  // Delivery estimate for the visitor's country (from cookie), using the fastest available method.
  const country = jar.get(COUNTRY_COOKIE)?.value ?? null;
  let deliveryText: string | null = null;
  if (country) {
    const zones = await db.shippingZone.findMany({ where: { active: true }, include: { methods: { where: { active: true } } } });
    const zone = findZone(zones, country);
    const fastest = zone?.methods.sort((a, b) => a.minTransitDays - b.minTransitDays)[0];
    if (fastest) {
      const prod = product.availability === "MADE_TO_ORDER" ? product.productionDays : 3;
      const est = estimateDelivery(prod, fastest.minTransitDays, fastest.maxTransitDays);
      deliveryText = `Estimated delivery to ${countryName(country)}: ${formatDate(est.min, { day: "numeric", month: "short" })} – ${formatDate(est.max, { day: "numeric", month: "short" })} (estimate; customs may add time).`;
    }
  }

  // Review eligibility: a paid order item for this product without a review.
  let reviewableItemId: string | null = null;
  if (user) {
    const item = await db.orderItem.findFirst({
      where: { productId: product.id, review: null, order: { userId: user.id, paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED"] } } },
      select: { id: true },
    });
    reviewableItemId = item?.id ?? null;
  }

  const related = await db.product.findMany({
    where: { ...publishedWhere, id: { not: product.id }, categories: { some: { categoryId: { in: categoryIds } } } },
    take: 4,
    orderBy: { salesCount: "desc" },
    include: productCardInclude,
  });
  const relatedCards = related.map((p) => toCardData({ product: p, pricing: cardPricing(p, discounts) }, ctx, saved));

  const primaryCat = product.categories[0]?.category;
  const lowest = Math.min(...product.variants.map((v) => toCents(v.price)));
  const highest = Math.max(...product.variants.map((v) => toCents(v.price)));
  const anyAvailable = variants.some((v) => v.available === null || v.available > 0);
  const productLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.shortDescription ?? product.title,
    sku: product.sku,
    brand: { "@type": "Brand", name: "TrueTuftedRugs" },
    material: product.material ?? undefined,
    color: product.colors.join(", ") || undefined,
    image: product.images.map((i) => (i.url.startsWith("http") ? i.url : absoluteUrl(i.url))),
    url: absoluteUrl(`/products/${product.slug}`),
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: ctx.base,
      lowPrice: (lowest / 100).toFixed(2),
      highPrice: (highest / 100).toFixed(2),
      offerCount: product.variants.length,
      availability: anyAvailable ? (product.availability === "MADE_TO_ORDER" ? "https://schema.org/PreOrder" : "https://schema.org/InStock") : "https://schema.org/OutOfStock",
    },
    ...(product.ratingCount > 0
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: product.ratingAvg.toString(), reviewCount: product.ratingCount } }
      : {}),
  };

  const details: [string, string | null | undefined][] = [
    ["Material", product.material],
    ["Shape", product.shape],
    ["Colour", product.colors.join(", ")],
    ["Style", product.style],
    ["Dimensions", product.dimensions ?? product.variants.map((v) => v.size ?? v.name).join(" · ")],
    ["Pile height", product.pileHeight],
    ["Backing", product.backing],
    ["Rooms", product.rooms.join(", ")],
    ["Construction", product.craftsmanship],
    ["Production time", product.availability === "MADE_TO_ORDER" ? `About ${product.productionDays} days before dispatch` : "Ready to ship"],
  ];
  const specs = (Array.isArray(product.specifications) ? product.specifications : []) as { label: string; value: string }[];

  return (
    <>
      <JsonLd data={productLd} />
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          ...(primaryCat ? [{ name: primaryCat.name, path: `/collections/${primaryCat.slug}` }] : [{ name: "Shop", path: "/shop" }]),
          { name: product.title, path: `/products/${product.slug}` },
        ])}
      />
      <div className="container-page pt-6">
        <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
          <Link href="/" className="hover:text-foreground">Home</Link> /{" "}
          {primaryCat ? <Link href={`/collections/${primaryCat.slug}`} className="hover:text-foreground">{primaryCat.name}</Link> : <Link href="/shop">Shop</Link>} /{" "}
          <span className="text-foreground">{product.title}</span>
        </nav>
      </div>
      <div className="container-page grid gap-10 pt-6 pb-16 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
        <ProductGallery images={product.images.map((i) => ({ url: i.url, alt: i.alt }))} title={product.title} />
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="eyebrow mb-3">{product.availability === "MADE_TO_ORDER" ? "Made to order" : "Ready to ship"}</p>
          <h1 className="text-4xl leading-tight sm:text-5xl">{product.title}</h1>
          {product.ratingCount > 0 && (
            <a href="#reviews" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
              <span className="flex text-brand">{Array.from({ length: 5 }).map((_, i) => <Star key={i} className={`size-3.5 ${i < Math.round(Number(product.ratingAvg)) ? "fill-current" : ""}`} />)}</span>
              {product.ratingAvg.toString()} · {product.ratingCount} review{product.ratingCount === 1 ? "" : "s"}
            </a>
          )}
          {product.shortDescription && <p className="mt-5 text-[15px] leading-7 text-foreground/80">{product.shortDescription}</p>}
          <div className="mt-8">
            <ProductPurchase
              productId={product.id}
              variants={variants}
              saved={saved.has(product.id)}
              madeToOrder={product.availability === "MADE_TO_ORDER"}
              productionDays={product.productionDays}
              allowCustomSize={product.allowCustomSize}
              productTitle={product.title}
            />
          </div>
          <p className="mt-6 text-xs leading-5 text-muted-foreground">
            {deliveryText ?? "Worldwide shipping. Delivery estimate and shipping cost are calculated for your country at checkout."}
          </p>
          <Accordion type="multiple" defaultValue={["description"]} className="mt-8 border-t border-border">
            <AccordionItem value="description">
              <AccordionTrigger className="text-xs tracking-[0.15em] uppercase hover:no-underline">Description</AccordionTrigger>
              <AccordionContent>
                <div className="prose-store"><ReactMarkdown remarkPlugins={[remarkGfm]}>{product.description}</ReactMarkdown></div>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="details">
              <AccordionTrigger className="text-xs tracking-[0.15em] uppercase hover:no-underline">Details &amp; specifications</AccordionTrigger>
              <AccordionContent>
                <dl className="grid grid-cols-[130px_1fr] gap-y-2 text-sm">
                  {[...details, ...specs.map((s) => [s.label, s.value] as [string, string])]
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-muted-foreground">{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                </dl>
              </AccordionContent>
            </AccordionItem>
            {product.careInstructions && (
              <AccordionItem value="care">
                <AccordionTrigger className="text-xs tracking-[0.15em] uppercase hover:no-underline">Care</AccordionTrigger>
                <AccordionContent className="text-sm leading-6">
                  {product.careInstructions} <Link href="/rug-care" className="underline">Full care guide</Link>
                </AccordionContent>
              </AccordionItem>
            )}
            <AccordionItem value="shipping">
              <AccordionTrigger className="text-xs tracking-[0.15em] uppercase hover:no-underline">Shipping &amp; returns</AccordionTrigger>
              <AccordionContent className="space-y-2 text-sm leading-6">
                <p>Shipped worldwide from India with tracked express carriers. Shipping cost is calculated at checkout by destination and rug size.</p>
                <p>International import duties and taxes are generally payable by the recipient — the policy for your country is shown at checkout.</p>
                <p>
                  {product.availability === "MADE_TO_ORDER" ? "Made-to-order rugs are not returnable unless damaged." : "Ready-to-ship rugs can be returned within 14 days of delivery."}{" "}
                  <Link href="/returns" className="underline">Returns policy</Link>
                </p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </div>

      <section id="reviews" className="container-page scroll-mt-24 border-t border-border py-16">
        <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
          <div>
            <h2 className="text-3xl">Reviews</h2>
            {product.ratingCount > 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">{product.ratingAvg.toString()} out of 5 · {product.ratingCount} review{product.ratingCount === 1 ? "" : "s"}</p>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">No reviews yet.</p>
            )}
            <div className="mt-6">
              {reviewableItemId ? (
                <ReviewForm orderItemId={reviewableItemId} />
              ) : (
                <p className="text-xs text-muted-foreground">Reviews can be written by customers who have purchased this rug.</p>
              )}
            </div>
          </div>
          <div className="space-y-8">
            {reviews.map((r) => (
              <article key={r.id} className="border-b border-border pb-8">
                <div className="flex items-center gap-3">
                  <span className="flex text-brand" aria-label={`${r.rating} out of 5`}>{Array.from({ length: 5 }).map((_, i) => <Star key={i} className={`size-3.5 ${i < r.rating ? "fill-current" : ""}`} />)}</span>
                  <span className="text-xs text-muted-foreground">{r.authorName} · {formatDate(r.createdAt)}{r.verifiedPurchase && " · Verified purchase"}</span>
                </div>
                {r.title && <h3 className="mt-3 font-display text-xl">{r.title}</h3>}
                <p className="mt-2 text-sm leading-6 text-foreground/85">{r.body}</p>
                {r.adminReply && (
                  <div className="mt-4 border-l-2 border-brand-soft pl-4 text-sm text-muted-foreground">
                    <p className="text-xs font-medium text-foreground">Reply from TrueTuftedRugs</p>
                    <p className="mt-1">{r.adminReply}</p>
                  </div>
                )}
              </article>
            ))}
          </div>
        </div>
      </section>

      {relatedCards.length > 0 && (
        <section className="container-page py-16">
          <h2 className="mb-8 text-3xl">You may also like</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-4">
            {relatedCards.map((c) => <ProductCard key={c.id} data={c} />)}
          </div>
        </section>
      )}
      <RecentlyViewed currentId={product.id} />
    </>
  );
}
