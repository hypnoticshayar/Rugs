import Link from "next/link";
import { ArrowRight, Gem, Globe2, Hand, Leaf, Palette, Ruler, type LucideIcon } from "lucide-react";
import { db } from "@/lib/db";
import { getActiveDiscounts, cardPricing, productCardInclude, productsByFlag, publishedWhere } from "@/lib/catalog";
import { getCurrencyContext, getStoreSettings } from "@/lib/currency";
import { toCardData } from "@/lib/card-data";
import { getSavedProductIds } from "@/lib/wishlist";
import { RugImage } from "@/components/store/rug-image";
import { ProductGrid } from "@/components/store/product-grid";
import { Countdown } from "@/components/store/countdown";
import { NewsletterForm } from "@/components/store/newsletter-form";
import { COLOR_SWATCHES, ROOMS } from "@/lib/constants";
import { cn } from "@/lib/utils";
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

const MARQUEE: [LucideIcon, string][] = [
  [Hand, "100% Handmade"],
  [Leaf, "Natural wool"],
  [Gem, "Hand-carved detail"],
  [Ruler, "Custom sizes"],
  [Palette, "Custom colours"],
  [Globe2, "Worldwide shipping"],
];

const CUSTOM_STEPS = ["Design & render", "Colours & yarn", "Approve artwork", "Hand-tufting", "Delivered"];

/** Section heading: small eyebrow, clean sans title, optional "View all →" link on the right. */
function Heading({ eyebrow, title, href, linkLabel = "View all", className }: { eyebrow?: string; title: string; href?: string; linkLabel?: string; className?: string }) {
  return (
    <div className={cn("mb-10 flex items-end justify-between gap-6", className)}>
      <div>
        {eyebrow && <p className="mb-2 text-[11px] font-medium tracking-[0.2em] text-muted-foreground uppercase">{eyebrow}</p>}
        <h2 className="font-sans text-3xl font-semibold tracking-tight sm:text-[2.5rem]">{title}</h2>
      </div>
      {href && (
        <Link href={href} className="group inline-flex shrink-0 items-center gap-1.5 text-sm text-foreground/80 hover:text-brand">
          {linkLabel} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}

function firstLine(text: string | null | undefined, max = 80) {
  if (!text) return null;
  const sentence = text.split(/(?<=[.!?])\s/)[0];
  return sentence.length > max ? `${sentence.slice(0, max - 1).trimEnd()}…` : sentence;
}

export default async function HomePage() {
  const now = new Date();
  const [settings, ctx, saved, hero, styles, bestSellers, newArrivals, readyRaw, campaign, reviews, galleryImages, testimonials] = await Promise.all([
    getStoreSettings(),
    getCurrencyContext(),
    getSavedProductIds(),
    db.banner.findFirst({
      where: { placement: "HERO", active: true, OR: [{ startsAt: null }, { startsAt: { lte: now } }], AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }] },
      orderBy: { sortOrder: "asc" },
    }),
    db.category.findMany({ where: { published: true, deletedAt: null, parentId: null }, orderBy: [{ featured: "desc" }, { sortOrder: "asc" }], take: 8 }),
    productsByFlag("bestSeller", 4),
    productsByFlag("newArrival", 4),
    db.product.findMany({ where: { ...publishedWhere, availability: "READY_TO_SHIP" }, orderBy: { salesCount: "desc" }, take: 4, include: productCardInclude }),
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

  const discounts = await getActiveDiscounts();
  const readyToShip = readyRaw.map((p) => ({ product: p, pricing: cardPricing(p, discounts) }));

  // Products included in the live campaign
  let saleItems: Awaited<ReturnType<typeof productsByFlag>> = [];
  if (campaign) {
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
  const heroTitle = hero?.title ?? home.heroTitle ?? "Handcrafted rugs. Timeless spaces.";
  const heroSubtitle = hero?.subtitle ?? home.heroSubtitle ?? "Hand-tufted in India from fine wool — shaped, carved and finished by hand, then shipped to your door worldwide.";

  return (
    <>
      {/* Hero — full-bleed image, bold headline, two actions */}
      <section className="relative isolate overflow-hidden bg-foreground">
        <div className="absolute inset-0 -z-10">
          <RugImage src={hero?.imageUrl ?? "/placeholders/hero.svg"} alt="" fill priority sizes="100vw" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0b3b3c]/90 via-[#0b3b3c]/55 to-[#0b3b3c]/10" />
        </div>
        <div className="container-page flex min-h-[min(72vh,760px)] flex-col justify-center py-24 text-white">
          <div className="max-w-2xl animate-fade-up">
            <p className="mb-5 text-[11px] font-medium tracking-[0.25em] text-white/80 uppercase">Hand-tufted in India · Shipped worldwide</p>
            <h1 className="font-sans text-5xl leading-[0.98] font-bold tracking-tight uppercase sm:text-6xl lg:text-7xl">{heroTitle}</h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-white/85">{heroSubtitle}</p>
            <div className="mt-10 flex flex-wrap gap-3">
              <Link href={hero?.ctaHref ?? "/shop"} className="inline-flex h-12 items-center rounded-sm bg-white px-7 text-sm font-medium text-[#0b3b3c] transition-colors hover:bg-brand-logo">
                {hero?.ctaLabel ?? "Browse rugs"}
              </Link>
              <Link href="/custom-rugs" className="inline-flex h-12 items-center rounded-sm border border-white/80 px-7 text-sm font-medium transition-colors hover:bg-white hover:text-[#0b3b3c]">
                Design a custom rug
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Why us — scrolling marquee band under the hero */}
      {show("showWhy") && (
        <section aria-label="Why TrueTuftedRugs" className="theme-deep group overflow-hidden border-y border-border">
          <div className="flex w-max animate-marquee group-hover:[animation-play-state:paused]">
            {[0, 1].map((copy) => (
              <ul key={copy} className="flex shrink-0 items-center" aria-hidden={copy === 1 || undefined}>
                {MARQUEE.map(([Icon, label]) => (
                  <li key={label} className="flex items-center gap-3 px-10 py-5 text-sm font-semibold tracking-[0.2em] whitespace-nowrap uppercase sm:px-14">
                    <Icon className="size-5 text-brand" strokeWidth={1.5} aria-hidden />
                    {label}
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </section>
      )}

      {/* Explore by style */}
      {styles.length > 0 && (
        <section id="collections" className="container-page scroll-mt-24 py-20 lg:py-24">
          <Heading eyebrow="Start with a mood" title="Explore by style" href="/shop" linkLabel="Browse all rugs" />
          <div className="grid grid-cols-2 gap-x-5 gap-y-10 sm:gap-x-8 lg:grid-cols-4">
            {styles.map((c) => (
              <Link key={c.id} href={`/collections/${c.slug}`} className="group block">
                <div className="relative aspect-square overflow-hidden rounded-md bg-card">
                  <div className="absolute inset-[12%] overflow-hidden shadow-sm transition-transform duration-500 group-hover:scale-[1.04]">
                    <RugImage src={c.imageUrl} alt={c.name} fill sizes="(min-width:1024px) 25vw, 50vw" />
                  </div>
                </div>
                <h3 className="mt-4 font-sans text-base font-semibold tracking-tight group-hover:text-brand">{c.name}</h3>
                {firstLine(c.description) && <p className="mt-1 text-sm leading-5 text-muted-foreground">{firstLine(c.description)}</p>}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Custom — split panel with process */}
      {show("showCustom") && (
        <section className="container-page py-8 lg:py-12">
          <div className="grid overflow-hidden rounded-md border border-border bg-card lg:grid-cols-2">
            <div className="relative min-h-80 lg:min-h-[480px]">
              <RugImage src="/placeholders/geometric-mustard.svg" alt="Custom rug design illustration" fill sizes="(min-width:1024px) 50vw, 100vw" />
            </div>
            <div className="flex flex-col justify-center p-8 sm:p-12 lg:p-14">
              <p className="mb-3 text-[11px] font-medium tracking-[0.2em] text-muted-foreground uppercase">Custom · Trade · Hospitality</p>
              <h2 className="font-sans text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">Custom rugs for homes, studios and commercial spaces.</h2>
              <p className="mt-5 max-w-lg text-[15px] leading-7 text-foreground/80">
                Share a size, a colour story or a sketch. We prepare artwork and a quotation, and our artisans hand-tuft a one-of-a-kind rug — for homeowners, interior designers, architects and hotels.
              </p>
              <ol className="mt-8 grid grid-cols-3 gap-x-4 gap-y-5 border-t border-border pt-6 sm:grid-cols-5">
                {CUSTOM_STEPS.map((step, i) => (
                  <li key={step}>
                    <span className="block text-xs font-semibold text-brand">0{i + 1}</span>
                    <span className="mt-1 block text-xs leading-4 text-foreground/80">{step}</span>
                  </li>
                ))}
              </ol>
              <Link href="/custom-rugs" className="mt-9 inline-flex h-11 w-fit items-center rounded-sm bg-foreground px-6 text-sm font-medium text-background transition-colors hover:bg-brand">
                Start a custom project
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Craft — values band */}
      {show("showCraft") && (
        <section className="container-page py-8 lg:py-10">
          <div className="grid gap-8 rounded-md bg-secondary/70 p-8 sm:p-12 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="mb-3 text-[11px] font-medium tracking-[0.2em] text-muted-foreground uppercase">Made slowly, by hand</p>
              <h2 className="font-sans text-3xl leading-tight font-semibold tracking-tight sm:text-[2.1rem]">Every rug is tufted, carved and finished by skilled artisans.</h2>
            </div>
            <div>
              <p className="text-[15px] leading-7 text-foreground/80">
                Drawn full-scale on cloth, tufted yarn by yarn, sheared and hand-carved along every contour, then washed, inspected and hand-bound before it ships. No machines, no shortcuts.
              </p>
              <Link href="/craftsmanship" className="group mt-5 inline-flex items-center gap-1.5 text-sm font-medium hover:text-brand">
                Read about our craft <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Ready to ship */}
      {readyToShip.length > 0 && (
        <section className="container-page py-20">
          <Heading eyebrow="Ready now · ships in days" title="Ready to ship" href="/shop?availability=ready" />
          <ProductGrid items={card(readyToShip)} />
        </section>
      )}

      {/* Limited-time sale */}
      {show("showSale") && campaign && (
        <section className="container-page py-6">
          <div className="theme-deep grid gap-10 rounded-md p-8 sm:p-12 lg:grid-cols-[1fr_2fr] lg:items-center">
            <div>
              <p className="text-[11px] font-medium tracking-[0.2em] text-brand uppercase">Limited time</p>
              <h2 className="mt-3 font-sans text-3xl font-semibold tracking-tight sm:text-4xl">{campaign.headline ?? campaign.name}</h2>
              {campaign.description && <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">{campaign.description}</p>}
              {campaign.showCountdown && campaign.endsAt && <Countdown endsAt={campaign.endsAt.toISOString()} className="mt-8" />}
              <Link href={`/sale/${campaign.slug}`} className="mt-8 inline-flex h-11 items-center rounded-sm bg-brand-logo px-6 text-sm font-medium text-[#0b3b3c] transition-colors hover:bg-white">
                Shop the sale
              </Link>
            </div>
            {saleItems.length > 0 && <ProductGrid items={card(saleItems)} className="md:grid-cols-2 xl:grid-cols-4" />}
          </div>
        </section>
      )}

      {/* Best sellers */}
      {bestSellers.length > 0 && (
        <section className="container-page py-20">
          <Heading eyebrow="Most loved" title="Best sellers" href="/shop?sort=best" />
          <ProductGrid items={card(bestSellers)} />
        </section>
      )}

      {/* New arrivals */}
      {newArrivals.length > 0 && (
        <section className="container-page py-20">
          <Heading eyebrow="Just off the frame" title="New arrivals" href="/shop?sort=newest" />
          <ProductGrid items={card(newArrivals)} />
        </section>
      )}

      {/* Shop by shape, colour & room */}
      {(show("showShapes") || show("showColors") || show("showRooms")) && (
        <section className="border-t border-border bg-card/60">
          <div className="container-page grid gap-14 py-20 lg:grid-cols-3">
            {show("showShapes") && (
              <div>
                <Heading eyebrow="Browse" title="By shape" className="mb-6" />
                <div className="grid grid-cols-3 gap-3">
                  {SHAPES.map((s) => (
                    <Link key={s.name} href={`/shop?shape=${encodeURIComponent(s.name)}`} className="group flex flex-col items-center gap-2 rounded-md border border-border bg-background py-4 transition-colors hover:border-brand">
                      <svg viewBox="0 0 80 80" className="size-10 fill-secondary stroke-foreground/60 transition-colors group-hover:fill-brand-logo" strokeWidth="1.2" aria-hidden>
                        {s.svg}
                      </svg>
                      <span className="text-[11px] text-foreground/80">{s.name}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {show("showColors") && (
              <div>
                <Heading eyebrow="Palette" title="By colour" className="mb-6" />
                <div className="flex flex-wrap gap-3">
                  {Object.entries(COLOR_SWATCHES).map(([name, swatch]) => (
                    <Link key={name} href={`/shop?color=${encodeURIComponent(name)}`} className="group flex w-14 flex-col items-center gap-1.5 text-center">
                      <span className="size-10 rounded-full border border-border ring-offset-2 ring-offset-background transition group-hover:ring-1 group-hover:ring-foreground" style={{ background: swatch }} />
                      <span className="text-[11px] text-muted-foreground group-hover:text-foreground">{name}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {show("showRooms") && (
              <div>
                <Heading eyebrow="Spaces" title="By room" className="mb-6" />
                <div className="grid grid-cols-2 gap-x-6">
                  {ROOMS.map((room) => (
                    <Link key={room} href={`/shop?room=${encodeURIComponent(room)}`} className="flex items-center justify-between border-b border-border py-3 text-sm hover:text-brand">
                      {room} <ArrowRight className="size-3.5" />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Reviews — only real, approved reviews and staff-entered testimonials */}
      {show("showReviews") && kindWords.length > 0 && (
        <section className="container-page py-20">
          <Heading eyebrow="Kind words" title="What our customers say" />
          <div className="grid gap-10 md:grid-cols-3">
            {kindWords.map((r) => (
              <figure key={r.id} className="border-l-2 border-brand-logo pl-6">
                <p className="sr-only">{r.rating} out of 5 stars</p>
                <blockquote className="text-[15px] leading-7 text-foreground/85">“{r.body.length > 240 ? `${r.body.slice(0, 240)}…` : r.body}”</blockquote>
                <figcaption className="mt-4 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{r.author}</span>
                  {r.product && <> · <Link href={`/products/${r.product.slug}`} className="underline underline-offset-2">{r.product.title}</Link></>}
                  {r.verified && " · Verified purchase"}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {/* Gallery */}
      {show("showGallery") && galleryImages.length >= 3 && (
        <section className="container-page py-12">
          <Heading
            eyebrow="@truetuftedrugs"
            title="In beautiful homes"
            href={(settings.social as Record<string, string>)?.instagram || undefined}
            linkLabel="Follow on Instagram"
          />
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {galleryImages.map((img) => (
              <Link key={img.id} href={`/products/${img.product.slug}`} className="group relative aspect-square overflow-hidden rounded-md bg-muted">
                <RugImage src={img.url} alt={img.alt ?? img.product.title} fill sizes="(min-width:640px) 16vw, 33vw" className="transition-transform duration-700 group-hover:scale-105" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Our story + newsletter */}
      {(show("showHeritage") || show("showNewsletter")) && (
        <section className="container-page py-20">
          <div className="grid gap-12 rounded-md border border-border bg-card p-8 sm:p-12 lg:grid-cols-2">
            {show("showHeritage") && (
              <div>
                <p className="mb-3 text-[11px] font-medium tracking-[0.2em] text-muted-foreground uppercase">Our story</p>
                <h2 className="font-sans text-2xl font-semibold tracking-tight sm:text-3xl">{home.heritageTitle ?? "A family craft, carried forward"}</h2>
                <p className="mt-4 text-[15px] leading-7 text-foreground/80">
                  {home.heritageBody ??
                    "TrueTuftedRugs began in a small workshop in India, where our family has worked alongside skilled artisans for years. Every rug still passes through the same careful hands."}
                </p>
                <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                  <Link href="/about" className="group inline-flex items-center gap-1.5 font-medium hover:text-brand">About us <ArrowRight className="size-3.5" /></Link>
                  {settings.supportEmail && <a href={`mailto:${settings.supportEmail}`} className="text-foreground/80 hover:text-brand">{settings.supportEmail}</a>}
                </div>
              </div>
            )}
            {show("showNewsletter") && (
              <div className={cn(show("showHeritage") && "lg:border-l lg:border-border lg:pl-12")}>
                <p className="mb-3 text-[11px] font-medium tracking-[0.2em] text-muted-foreground uppercase">The journal</p>
                <h2 className="font-sans text-2xl font-semibold tracking-tight sm:text-3xl">Be first to see new rugs</h2>
                <p className="mt-4 text-sm text-muted-foreground">New collections, artisan stories and early access to sales — a few times a month.</p>
                <div className="mt-6">
                  <NewsletterForm source="homepage" />
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </>
  );
}
