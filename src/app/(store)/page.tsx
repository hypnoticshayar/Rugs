import Link from "next/link";
import { ArrowRight, Gem, Globe2, HandHeart, Ruler, Sparkles, Star } from "lucide-react";
import { db } from "@/lib/db";
import { getActiveDiscounts, cardPricing, productCardInclude, productsByFlag, publishedWhere } from "@/lib/catalog";
import { getCurrencyContext, getStoreSettings } from "@/lib/currency";
import { toCardData } from "@/lib/card-data";
import { getSavedProductIds } from "@/lib/wishlist";
import { RugImage } from "@/components/store/rug-image";
import { ProductGrid } from "@/components/store/product-grid";
import { SectionHeading } from "@/components/store/section";
import { Countdown } from "@/components/store/countdown";
import { NewsletterForm } from "@/components/store/newsletter-form";
import { COLOR_SWATCHES, ROOMS } from "@/lib/constants";
import type { Prisma } from "@/generated/prisma/client";

export const dynamic = "force-dynamic";

type HomepageConfig = {
  showSale?: boolean;
  showShapes?: boolean;
  showColors?: boolean;
  showRooms?: boolean;
  showCustom?: boolean;
  showCraft?: boolean;
  showHeritage?: boolean;
  showWhy?: boolean;
  showReviews?: boolean;
  showGallery?: boolean;
  showNewsletter?: boolean;
  heroTitle?: string;
  heroSubtitle?: string;
  heritageTitle?: string;
  heritageBody?: string;
};

const SHAPES: { name: string; svg: React.ReactNode }[] = [
  { name: "Rectangle", svg: <rect x="14" y="20" width="52" height="40" /> },
  { name: "Round", svg: <circle cx="40" cy="40" r="24" /> },
  { name: "Runner", svg: <rect x="28" y="8" width="24" height="64" /> },
  { name: "Irregular", svg: <path d="M20 34 C 22 18, 48 14, 58 24 S 66 50, 54 60 S 22 66, 18 52 S 18 40, 20 34Z" /> },
  { name: "Square", svg: <rect x="18" y="18" width="44" height="44" /> },
  { name: "Animal Shape", svg: <path d="M22 48 C 14 48 14 36 24 36 C 24 24 40 22 42 32 C 48 22 64 26 62 38 C 70 40 68 52 60 52 L 26 52 C 24 52 22 50 22 48Z" /> },
];

export default async function HomePage() {
  const now = new Date();
  const [settings, ctx, saved, hero, featuredCats, bestSellers, newArrivals, campaign, reviews, galleryImages, testimonials] = await Promise.all([
    getStoreSettings(),
    getCurrencyContext(),
    getSavedProductIds(),
    db.banner.findFirst({
      where: { placement: "HERO", active: true, OR: [{ startsAt: null }, { startsAt: { lte: now } }], AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }] },
      orderBy: { sortOrder: "asc" },
    }),
    db.category.findMany({ where: { featured: true, published: true, deletedAt: null }, orderBy: { sortOrder: "asc" }, take: 6 }),
    productsByFlag("bestSeller", 4),
    productsByFlag("newArrival", 4),
    db.saleCampaign.findFirst({
      where: { status: { in: ["ACTIVE", "SCHEDULED"] }, showOnHomepage: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      orderBy: { startsAt: "desc" },
      include: { discounts: { where: { active: true, deletedAt: null }, include: { products: true, categories: true } } },
    }),
    db.productReview.findMany({
      where: { status: "APPROVED", rating: { gte: 4 } },
      orderBy: { createdAt: "desc" },
      take: 3,
      include: { product: { select: { title: true, slug: true } } },
    }),
    db.productImage.findMany({ where: { product: publishedWhere }, orderBy: { createdAt: "desc" }, take: 6, include: { product: { select: { slug: true, title: true } } } }),
    db.testimonial.findMany({ where: { published: true }, orderBy: { sortOrder: "asc" }, take: 3 }),
  ]);
  // Real approved reviews first, then testimonials entered by staff from genuine customer feedback.
  const kindWords = [
    ...reviews.map((r) => ({ id: r.id, rating: r.rating, body: r.body, author: r.authorName, product: r.product, verified: r.verifiedPurchase })),
    ...testimonials.map((t) => ({ id: t.id, rating: t.rating, body: t.body, author: [t.author, t.location].filter(Boolean).join(", "), product: null, verified: false })),
  ].slice(0, 3);
  const home = (settings.homepage ?? {}) as HomepageConfig;
  const show = (key: keyof HomepageConfig) => home[key] !== false;

  // Products included in the live campaign
  let saleItems: Awaited<ReturnType<typeof productsByFlag>> = [];
  if (campaign) {
    const discounts = await getActiveDiscounts();
    const or: Prisma.ProductWhereInput[] = [];
    for (const d of campaign.discounts) {
      if (d.scope === "STOREWIDE") or.push({});
      if (d.scope === "PRODUCTS") or.push({ id: { in: d.products.map((p) => p.productId) } });
      if (d.scope === "CATEGORIES") or.push({ categories: { some: { categoryId: { in: d.categories.map((c) => c.categoryId) } } } });
    }
    if (or.length) {
      const products = await db.product.findMany({ where: { AND: [publishedWhere, { OR: or }] }, take: 4, include: productCardInclude, orderBy: { salesCount: "desc" } });
      saleItems = products.map((p) => ({ product: p, pricing: cardPricing(p, discounts) }));
    }
  }

  const card = (items: typeof bestSellers) => items.map((i) => toCardData(i, ctx, saved));
  const heroTitle = hero?.title ?? home.heroTitle ?? "Handcrafted Rugs. Timeless Spaces.";
  const heroSubtitle = hero?.subtitle ?? home.heroSubtitle ?? "Hand-tufted in India from fine wool — shaped, carved and finished by hand.";

  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <RugImage src={hero?.imageUrl ?? "/placeholders/hero.svg"} alt="" fill priority sizes="100vw" />
          <div className="absolute inset-0 bg-gradient-to-r from-background/90 via-background/60 to-transparent" />
        </div>
        <div className="container-page flex min-h-[min(78vh,820px)] flex-col justify-center py-24">
          <div className="max-w-xl animate-fade-up">
            <p className="eyebrow mb-6">Hand-tufted in India · Shipped worldwide</p>
            <h1 className="text-5xl leading-[1.02] sm:text-6xl lg:text-7xl">{heroTitle}</h1>
            <p className="mt-6 max-w-md text-base leading-7 text-foreground/80">{heroSubtitle}</p>
            <div className="mt-10 flex flex-wrap gap-3">
              <Link href={hero?.ctaHref ?? "/shop"} className="inline-flex h-12 items-center bg-foreground px-8 text-xs tracking-[0.2em] text-background uppercase transition-colors hover:bg-brand">
                {hero?.ctaLabel ?? "Shop Now"}
              </Link>
              <Link href="#collections" className="inline-flex h-12 items-center border border-foreground px-8 text-xs tracking-[0.2em] uppercase transition-colors hover:bg-foreground hover:text-background">
                Explore Collections
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Featured collections */}
      {featuredCats.length > 0 && (
        <section id="collections" className="container-page scroll-mt-24 py-20 lg:py-28">
          <SectionHeading eyebrow="Collections" title="Find your rug" href="/shop" linkLabel="Shop all rugs" />
          <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
            {featuredCats.map((c, i) => (
              <Link key={c.id} href={`/collections/${c.slug}`} className={`group relative block overflow-hidden bg-muted ${i === 0 ? "row-span-2 aspect-[4/5] lg:aspect-auto" : "aspect-[4/3]"}`}>
                <RugImage src={c.imageUrl} alt={c.name} fill sizes="(min-width:1024px) 33vw, 50vw" className="transition-transform duration-700 group-hover:scale-[1.04]" />
                <div className="absolute inset-0 bg-gradient-to-t from-foreground/55 via-transparent to-transparent" />
                <div className="absolute inset-x-5 bottom-5 text-background">
                  <h3 className="text-2xl sm:text-3xl">{c.name}</h3>
                  <span className="mt-1 inline-flex items-center gap-2 text-[11px] tracking-[0.2em] uppercase opacity-90">
                    Discover <ArrowRight className="size-3" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Best sellers */}
      {bestSellers.length > 0 && (
        <section className="container-page py-12">
          <SectionHeading eyebrow="Most loved" title="Best sellers" href="/shop?sort=best" />
          <ProductGrid items={card(bestSellers)} />
        </section>
      )}

      {/* Limited-time sale */}
      {show("showSale") && campaign && (
        <section className="my-20 bg-foreground text-background">
          <div className="container-page grid gap-12 py-20 lg:grid-cols-[1fr_2fr] lg:items-center">
            <div>
              <p className="text-[11px] tracking-[0.25em] uppercase opacity-70">Limited time</p>
              <h2 className="mt-4 text-4xl sm:text-5xl">{campaign.headline ?? campaign.name}</h2>
              {campaign.description && <p className="mt-4 max-w-sm text-sm leading-6 opacity-80">{campaign.description}</p>}
              {campaign.showCountdown && campaign.endsAt && <Countdown endsAt={campaign.endsAt.toISOString()} className="mt-8" />}
              <Link href={`/sale/${campaign.slug}`} className="mt-10 inline-flex h-12 items-center border border-background px-8 text-xs tracking-[0.2em] uppercase transition-colors hover:bg-background hover:text-foreground">
                Shop the sale
              </Link>
            </div>
            {saleItems.length > 0 && (
              <div className="[&_a]:text-background [&_p]:text-background/70 [&_.text-brand]:text-brand-soft">
                <ProductGrid items={card(saleItems)} className="md:grid-cols-2 xl:grid-cols-4" />
              </div>
            )}
          </div>
        </section>
      )}

      {/* New arrivals */}
      {newArrivals.length > 0 && (
        <section className="container-page py-12">
          <SectionHeading eyebrow="Just off the frame" title="New arrivals" href="/shop?sort=newest" />
          <ProductGrid items={card(newArrivals)} />
        </section>
      )}

      {/* Shop by shape */}
      {show("showShapes") && (
        <section className="container-page py-20">
          <SectionHeading eyebrow="Browse" title="Shop by shape" align="center" />
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
            {SHAPES.map((s) => (
              <Link key={s.name} href={`/shop?shape=${encodeURIComponent(s.name)}`} className="group flex flex-col items-center gap-3 border border-border bg-card py-8 transition-colors hover:border-foreground">
                <svg viewBox="0 0 80 80" className="size-14 fill-sand stroke-foreground/60 transition-colors group-hover:fill-brand-soft" strokeWidth="1.2" aria-hidden>
                  {s.svg}
                </svg>
                <span className="text-xs tracking-[0.15em] uppercase">{s.name}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Shop by colour & room */}
      {(show("showColors") || show("showRooms")) && (
        <section className="container-page grid gap-16 py-12 lg:grid-cols-2">
          {show("showColors") && (
            <div>
              <SectionHeading eyebrow="Palette" title="Shop by colour" className="mb-8" />
              <div className="flex flex-wrap gap-4">
                {Object.entries(COLOR_SWATCHES).map(([name, swatch]) => (
                  <Link key={name} href={`/shop?color=${encodeURIComponent(name)}`} className="group flex w-16 flex-col items-center gap-2 text-center">
                    <span className="size-12 rounded-full border border-border ring-offset-2 ring-offset-background transition group-hover:ring-1 group-hover:ring-foreground" style={{ background: swatch }} />
                    <span className="text-[11px] text-muted-foreground group-hover:text-foreground">{name}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
          {show("showRooms") && (
            <div>
              <SectionHeading eyebrow="Spaces" title="Shop by room" className="mb-8" />
              <div className="grid grid-cols-2 gap-3">
                {ROOMS.map((room) => (
                  <Link key={room} href={`/shop?room=${encodeURIComponent(room)}`} className="flex items-center justify-between border-b border-border py-3 text-sm hover:text-brand">
                    {room} <ArrowRight className="size-3.5" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Custom rug */}
      {show("showCustom") && (
        <section className="container-page py-20">
          <div className="grid overflow-hidden border border-border bg-card lg:grid-cols-2">
            <div className="relative min-h-80">
              <RugImage src="/placeholders/geometric-mustard.svg" alt="Custom rug design illustration" fill sizes="(min-width:1024px) 50vw, 100vw" />
            </div>
            <div className="flex flex-col justify-center p-10 lg:p-16">
              <p className="eyebrow mb-4">Made for you</p>
              <h2 className="text-4xl">Your design, your size, hand-tufted</h2>
              <p className="mt-5 text-[15px] leading-7 text-foreground/80">
                Share a size, a colour story or a sketch. Our design team will prepare artwork and a quotation, and our artisans will tuft a one-of-a-kind rug for your space.
              </p>
              <ul className="mt-6 space-y-2 text-sm text-foreground/80">
                {["Any size or shape", "Custom colour matching", "Logo & personalised rugs", "Free design consultation"].map((t) => (
                  <li key={t} className="flex items-center gap-3"><Sparkles className="size-3.5 text-brand" /> {t}</li>
                ))}
              </ul>
              <Link href="/custom-rugs" className="mt-10 inline-flex h-12 w-fit items-center bg-foreground px-8 text-xs tracking-[0.2em] text-background uppercase hover:bg-brand">
                Request a custom rug
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Craftsmanship */}
      {show("showCraft") && (
        <section className="bg-secondary/60 py-24">
          <div className="container-page">
            <SectionHeading eyebrow="Our craft" title="Made slowly, by hand" href="/craftsmanship" linkLabel="Read more" />
            <ol className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Design", "Each design is drawn full-scale onto cotton cloth stretched on a frame."],
                ["Tufting", "Artisans punch wool through the cloth, yarn by yarn, colour by colour."],
                ["Carving", "The pile is sheared, then hand-carved along every contour for depth."],
                ["Finishing", "Washed, sun-dried, inspected and hand-bound before it ships."],
              ].map(([title, text], i) => (
                <li key={title} className="border-t border-foreground/20 pt-6">
                  <span className="font-display text-4xl text-brand">0{i + 1}</span>
                  <h3 className="mt-3 text-2xl">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-foreground/75">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {/* Heritage */}
      {show("showHeritage") && (
        <section className="container-page grid gap-12 py-24 lg:grid-cols-2 lg:items-center">
          <div className="relative aspect-[5/4] bg-muted">
            <RugImage src="/placeholders/irregular-ivory.svg" alt="Illustration of a hand-tufted rug" fill sizes="(min-width:1024px) 50vw, 100vw" />
          </div>
          <div className="max-w-lg">
            <p className="eyebrow mb-4">Our story</p>
            <h2 className="text-4xl">{home.heritageTitle ?? "A family craft, carried forward"}</h2>
            <p className="mt-6 text-[15px] leading-7 text-foreground/80">
              {home.heritageBody ??
                "TrueTuftedRugs began in a small workshop in India, where our family has worked alongside skilled artisans for years. Every rug still passes through the same careful hands."}
            </p>
            <Link href="/about" className="mt-8 inline-flex border-b border-foreground pb-0.5 text-xs tracking-[0.2em] uppercase hover:text-brand">
              About us
            </Link>
          </div>
        </section>
      )}

      {/* Why choose us */}
      {show("showWhy") && (
        <section className="border-y border-border">
          <div className="container-page grid gap-10 py-16 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [HandHeart, "Genuinely handmade", "Tufted and carved by artisans — never machine-made."],
              [Gem, "Premium wool", "Dense New Zealand and Indian wool, bamboo silk accents."],
              [Ruler, "Custom sizes", "Many designs can be made to your exact dimensions."],
              [Globe2, "Worldwide delivery", "Tracked express shipping to most countries."],
            ].map(([Icon, title, text]) => {
              const I = Icon as typeof HandHeart;
              return (
                <div key={title as string} className="flex gap-4">
                  <I className="mt-1 size-5 shrink-0 text-brand" strokeWidth={1.5} />
                  <div>
                    <h3 className="font-display text-xl">{title as string}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{text as string}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Reviews — only real, approved reviews */}
      {show("showReviews") && kindWords.length > 0 && (
        <section className="container-page py-24">
          <SectionHeading eyebrow="Kind words" title="From our customers" align="center" />
          <div className="grid gap-8 md:grid-cols-3">
            {kindWords.map((r) => (
              <figure key={r.id} className="flex flex-col border border-border bg-card p-8">
                <div className="flex gap-0.5 text-brand" aria-label={`${r.rating} out of 5 stars`}>
                  {Array.from({ length: r.rating }).map((_, i) => <Star key={i} className="size-4 fill-current" />)}
                </div>
                <blockquote className="mt-4 flex-1 font-display text-xl leading-snug">“{r.body.length > 220 ? `${r.body.slice(0, 220)}…` : r.body}”</blockquote>
                <figcaption className="mt-6 text-xs text-muted-foreground">
                  {r.author}
                  {r.product && <> · <Link href={`/products/${r.product.slug}`} className="underline">{r.product.title}</Link></>}
                  {r.verified && " · Verified purchase"}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {/* Gallery */}
      {show("showGallery") && galleryImages.length >= 3 && (
        <section className="py-16">
          <div className="container-page mb-8 flex items-end justify-between">
            <div>
              <p className="eyebrow mb-3">@truetuftedrugs</p>
              <h2 className="text-3xl sm:text-4xl">In beautiful homes</h2>
            </div>
            {(settings.social as Record<string, string>)?.instagram && (
              <a href={(settings.social as Record<string, string>).instagram} target="_blank" rel="noopener noreferrer" className="border-b border-foreground pb-0.5 text-xs tracking-[0.18em] uppercase">
                Follow on Instagram
              </a>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">
            {galleryImages.map((img) => (
              <Link key={img.id} href={`/products/${img.product.slug}`} className="group relative aspect-square overflow-hidden bg-muted">
                <RugImage src={img.url} alt={img.alt ?? img.product.title} fill sizes="(min-width:640px) 16vw, 33vw" className="transition-transform duration-700 group-hover:scale-105" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Newsletter */}
      {show("showNewsletter") && (
        <section className="container-page py-20">
          <div className="mx-auto max-w-xl text-center">
            <p className="eyebrow mb-4">The journal</p>
            <h2 className="text-4xl">Be first to see new rugs</h2>
            <p className="mt-4 text-sm text-muted-foreground">New collections, artisan stories and early access to sales — a few times a month.</p>
            <div className="mt-8">
              <NewsletterForm source="homepage" />
            </div>
          </div>
        </section>
      )}
    </>
  );
}
