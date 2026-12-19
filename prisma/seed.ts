/**
 * Development seed data. Run with `npm run db:seed`.
 * Sample products use abstract placeholder artwork and are clearly marked as samples —
 * replace them with your real catalogue (Admin → Products, or Admin → Products → Import from Etsy).
 * No reviews or testimonials are seeded: those must come from real customers.
 *
 * Sample products, coupons and the demo sale are only created when SEED_SAMPLE_DATA
 * is "true" (the default outside production). For a production database run:
 *   SEED_SAMPLE_DATA=false npm run db:seed
 * which only creates store settings, shipping zones, CMS pages/FAQs and the admin user.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { pages, faqs } from "./seed-content";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: (process.env.DATABASE_URL ?? process.env.NETLIFY_DATABASE_URL)! }) });

const img = (name: string) => `/placeholders/${name}.svg`;

async function seedSettings() {
  await db.storeSettings.upsert({
    where: { id: "store" },
    update: {},
    create: {
      id: "store",
      baseCurrency: "USD",
      supportEmail: "hello@truetuftedrugs.com",
      originCountry: "IN",
      homepage: {
        showSale: true,
        showShapes: true,
        showColors: true,
        showRooms: true,
        showCustom: true,
        showCraft: true,
        showHeritage: true,
        showWhy: true,
        showReviews: true,
        showGallery: true,
        showNewsletter: true,
        heroTitle: "Handcrafted Rugs. Timeless Spaces.",
        heroSubtitle:
          "Hand-tufted in India from fine wool, each rug is shaped, carved and finished by hand — made to be lived on for decades.",
        heritageTitle: "A family craft, carried forward",
        heritageBody:
          "TrueTuftedRugs began in a small workshop in India, where our family has worked alongside skilled weavers and tufters for years. Every piece still passes through the same careful hands — from drawing the design on cloth to the final hand-carving of each contour.",
      },
      footer: {
        tagline: "Hand-tufted rugs made by artisans in India, shipped worldwide.",
      },
      social: {
        instagram: "https://www.instagram.com/",
        etsy: "https://www.etsy.com/shop/TrueTuftedRugs",
        pinterest: "https://www.pinterest.com/",
      },
    },
  });

  const rates = [
    ["INR", "84.00000000", "₹"],
    ["EUR", "0.92000000", "€"],
    ["GBP", "0.79000000", "£"],
    ["CAD", "1.37000000", "CA$"],
    ["AUD", "1.52000000", "A$"],
    ["AED", "3.67250000", "AED"],
  ] as const;
  for (const [code, rate, symbol] of rates) {
    await db.currencyRate.upsert({ where: { code }, update: {}, create: { code, rate, symbol } });
  }
}

async function seedCategories() {
  const cats = [
    ["Modern Abstract Rugs", "modern-abstract-rugs", "Fluid forms and painterly compositions, tufted by hand in soft wool.", "abstract-terracotta", true],
    ["Geometric Rugs", "geometric-rugs", "Arches, grids and bold lines for architectural interiors.", "geometric-arches", true],
    ["Irregular Shape Rugs", "irregular-shape-rugs", "Organic, free-form silhouettes that break the rectangle.", "irregular-ivory", true],
    ["Solid Color Rugs", "solid-color-rugs", "Quiet, tonal rugs that let texture lead.", "solid-sand", false],
    ["Round Rugs", "round-rugs", "Circular rugs for dining tables, nooks and nurseries.", "round-sage", true],
    ["Runner Rugs", "runner-rugs", "Long, narrow rugs for hallways, kitchens and bedsides.", "runner-charcoal", false],
    ["Floral Rugs", "floral-rugs", "Botanical motifs, softly sculpted.", "floral-blush", false],
    ["Animal Shape Rugs", "animal-shape-rugs", "Playful shaped rugs for kids' rooms and nurseries.", "kids-cloud", false],
    ["Custom Rugs", "custom-rugs", "Your size, your colours, your design — made to order.", "geometric-mustard", true],
    ["Luxury Wool Rugs", "luxury-wool-rugs", "Our finest New Zealand wool and bamboo-silk pieces.", "abstract-navy", true],
  ] as const;
  const out: Record<string, string> = {};
  for (const [i, [name, slug, description, image, featured]] of cats.entries()) {
    const c = await db.category.upsert({
      where: { slug },
      update: {},
      create: { name, slug, description, imageUrl: img(image), sortOrder: i, featured, seoDescription: `${description} Handmade hand-tufted rugs from TrueTuftedRugs.` },
    });
    out[slug] = c.id;
  }
  return out;
}

async function seedShipping() {
  const standard = await db.shippingProfile.upsert({
    where: { name: "Standard rugs" },
    update: {},
    create: { name: "Standard rugs", description: "Rugs up to 6x9 ft", isDefault: true },
  });
  const oversized = await db.shippingProfile.upsert({
    where: { name: "Oversized rugs" },
    update: {},
    create: { name: "Oversized rugs", description: "8x10 ft and larger — volumetric weight" },
  });
  if ((await db.shippingZone.count()) > 0) return { standard: standard.id, oversized: oversized.id };

  const zones = [
    {
      name: "India (domestic)",
      countries: ["IN"],
      taxRate: "5.00",
      taxInclusive: true,
      taxLabel: "GST",
      dutiesPolicy: "NOT_APPLICABLE" as const,
      dutiesNote: "Prices include GST.",
      methods: [{ name: "Standard Courier", carrier: "Delhivery", min: 3, max: 6, threshold: "250.00", base: "8.00", perKg: "0.50", over: "15.00" }],
    },
    {
      name: "United States & Canada",
      countries: ["US", "CA"],
      dutiesPolicy: "BUYER_PAYS" as const,
      dutiesNote: "Import duties and taxes, if any, are not included and are payable by the recipient on delivery.",
      methods: [
        { name: "DHL Express", carrier: "DHL Express", min: 4, max: 7, threshold: "600.00", base: "45.00", perKg: "6.00", over: "95.00" },
        { name: "FedEx International Economy", carrier: "FedEx International", min: 7, max: 12, threshold: null, base: "35.00", perKg: "4.50", over: "75.00" },
      ],
    },
    {
      name: "United Kingdom & Europe",
      countries: ["GB", "IE", "FR", "DE", "NL", "BE", "LU", "IT", "ES", "PT", "AT", "CH", "SE", "DK", "NO", "FI", "PL", "CZ", "GR"],
      dutiesPolicy: "BUYER_PAYS" as const,
      dutiesNote: "VAT, import duties and customs fees are not included and are payable by the recipient on delivery.",
      methods: [
        { name: "DHL Express", carrier: "DHL Express", min: 4, max: 7, threshold: "600.00", base: "42.00", perKg: "5.50", over: "90.00" },
        { name: "UPS Worldwide Saver", carrier: "UPS Worldwide", min: 6, max: 10, threshold: null, base: "36.00", perKg: "4.50", over: "80.00" },
      ],
    },
    {
      name: "Australia & New Zealand",
      countries: ["AU", "NZ"],
      dutiesPolicy: "BUYER_PAYS" as const,
      dutiesNote: "GST and import duties, if applicable, are payable by the recipient.",
      methods: [{ name: "DHL Express", carrier: "DHL Express", min: 5, max: 9, threshold: "700.00", base: "48.00", perKg: "6.50", over: "100.00" }],
    },
    {
      name: "Middle East",
      countries: ["AE", "SA", "QA", "KW", "BH", "OM"],
      dutiesPolicy: "BUYER_PAYS" as const,
      dutiesNote: "Customs duties and VAT, if applicable, are payable by the recipient.",
      methods: [{ name: "Aramex Priority", carrier: "Aramex", min: 4, max: 8, threshold: "500.00", base: "30.00", perKg: "4.00", over: "65.00" }],
    },
    {
      name: "Rest of world",
      countries: ["*"],
      dutiesPolicy: "BUYER_PAYS" as const,
      dutiesNote: "Import duties, taxes and customs fees are not included and are the responsibility of the recipient.",
      methods: [{ name: "International Express", carrier: "DHL Express", min: 6, max: 12, threshold: null, base: "55.00", perKg: "7.00", over: "110.00" }],
    },
  ];

  for (const [i, z] of zones.entries()) {
    await db.shippingZone.create({
      data: {
        name: z.name,
        countries: z.countries,
        taxRate: z.taxRate ?? "0",
        taxInclusive: z.taxInclusive ?? false,
        taxLabel: z.taxLabel ?? null,
        dutiesPolicy: z.dutiesPolicy,
        dutiesNote: z.dutiesNote,
        sortOrder: i,
        methods: {
          create: z.methods.map((m, j) => ({
            name: m.name,
            carrier: m.carrier,
            minTransitDays: m.min,
            maxTransitDays: m.max,
            freeShippingThreshold: m.threshold,
            sortOrder: j,
            rates: {
              create: [
                { profileId: null, rateType: "WEIGHT_BASED", baseRate: m.base, perKgRate: m.perKg, perItemRate: "10.00" },
                { profileId: oversized.id, rateType: "WEIGHT_BASED", baseRate: m.over, perKgRate: m.perKg, perItemRate: "25.00" },
              ],
            },
          })),
        },
      },
    });
  }
  return { standard: standard.id, oversized: oversized.id };
}

type VariantSeed = { size: string; price: string; compareAt?: string; stock?: number; weight: string; oversized?: boolean };

async function seedProducts(cats: Record<string, string>, profiles: { standard: string; oversized: string }) {
  if ((await db.product.count()) > 0) return;
  const SAMPLE_NOTE = "\n\n*Sample listing for development — replace with your real product details and photography.*";
  const products: {
    title: string;
    sku: string;
    image: string[];
    cats: string[];
    shape: string;
    colors: string[];
    material: string;
    style: string;
    rooms: string[];
    availability: "READY_TO_SHIP" | "MADE_TO_ORDER";
    flags?: { featured?: boolean; bestSeller?: boolean; newArrival?: boolean };
    desc: string;
    variants: VariantSeed[];
    customSize?: boolean;
  }[] = [
    {
      title: "Terra Dune Abstract Wool Rug",
      sku: "TTR-TERRA",
      image: ["abstract-terracotta", "geometric-mustard"],
      cats: ["modern-abstract-rugs", "luxury-wool-rugs"],
      shape: "Rectangle",
      colors: ["Terracotta", "Cream", "Brown"],
      material: "New Zealand Wool",
      style: "Modern Abstract",
      rooms: ["Living Room", "Bedroom"],
      availability: "MADE_TO_ORDER",
      flags: { featured: true, bestSeller: true },
      desc: "Layered dunes in terracotta and cream, hand-tufted in dense New Zealand wool with hand-carved contours that catch the light.",
      variants: [
        { size: "3x5 ft", price: "240.00", weight: "4.5" },
        { size: "5x8 ft", price: "520.00", weight: "11" },
        { size: "8x10 ft", price: "980.00", weight: "22", oversized: true },
      ],
      customSize: true,
    },
    {
      title: "Arcadia Arches Geometric Rug",
      sku: "TTR-ARCADIA",
      image: ["geometric-arches", "solid-sand"],
      cats: ["geometric-rugs"],
      shape: "Rectangle",
      colors: ["Sage", "Sand", "Charcoal"],
      material: "Indian Wool",
      style: "Geometric",
      rooms: ["Living Room", "Office"],
      availability: "READY_TO_SHIP",
      flags: { featured: true, newArrival: true },
      desc: "Soft architectural arches in sage and sand against a charcoal band — a calm, modern statement.",
      variants: [
        { size: "4x6 ft", price: "360.00", compareAt: "420.00", stock: 3, weight: "7" },
        { size: "6x9 ft", price: "690.00", compareAt: "790.00", stock: 1, weight: "15" },
      ],
    },
    {
      title: "Olive Grove Round Rug",
      sku: "TTR-OLIVE",
      image: ["round-sage"],
      cats: ["round-rugs", "modern-abstract-rugs"],
      shape: "Round",
      colors: ["Sage", "Green", "Ivory"],
      material: "New Zealand Wool",
      style: "Organic",
      rooms: ["Dining Room", "Bedroom", "Nursery"],
      availability: "READY_TO_SHIP",
      flags: { bestSeller: true },
      desc: "A round rug with a sage border and a single flowing line — perfect under a dining table or in a reading nook.",
      variants: [
        { size: "5 ft round", price: "390.00", stock: 4, weight: "8" },
        { size: "6 ft round", price: "520.00", stock: 2, weight: "11" },
      ],
    },
    {
      title: "Noir Line Hallway Runner",
      sku: "TTR-NOIR",
      image: ["runner-charcoal"],
      cats: ["runner-rugs", "geometric-rugs"],
      shape: "Runner",
      colors: ["Charcoal", "Beige", "Brown"],
      material: "Wool & Cotton",
      style: "Minimalist",
      rooms: ["Hallway", "Entryway"],
      availability: "READY_TO_SHIP",
      desc: "Charcoal runner with fine sand bands and a warm brown edge — durable enough for the busiest hallway.",
      variants: [
        { size: "2.5x8 ft", price: "280.00", stock: 5, weight: "5" },
        { size: "2.5x10 ft", price: "340.00", stock: 2, weight: "6.5" },
      ],
    },
    {
      title: "Pebble Irregular Shape Rug",
      sku: "TTR-PEBBLE",
      image: ["irregular-ivory", "abstract-terracotta"],
      cats: ["irregular-shape-rugs", "modern-abstract-rugs"],
      shape: "Irregular",
      colors: ["Ivory", "Beige", "Rust"],
      material: "New Zealand Wool",
      style: "Organic",
      rooms: ["Living Room", "Bedroom"],
      availability: "MADE_TO_ORDER",
      flags: { featured: true, newArrival: true },
      desc: "An organic, pebble-shaped rug in ivory with a sculpted inner form and a single rust line.",
      variants: [
        { size: "4x6 ft", price: "380.00", weight: "6.5" },
        { size: "5x7 ft", price: "560.00", weight: "10" },
      ],
      customSize: true,
    },
    {
      title: "Sandstone Solid Wool Rug",
      sku: "TTR-SANDSTONE",
      image: ["solid-sand"],
      cats: ["solid-color-rugs", "luxury-wool-rugs"],
      shape: "Rectangle",
      colors: ["Sand", "Beige"],
      material: "Wool & Bamboo Silk",
      style: "Minimalist",
      rooms: ["Living Room", "Bedroom", "Office"],
      availability: "MADE_TO_ORDER",
      desc: "A tonal sand rug with a subtle carved border; bamboo silk adds a gentle sheen.",
      variants: [
        { size: "5x8 ft", price: "560.00", weight: "11" },
        { size: "8x10 ft", price: "1040.00", weight: "22", oversized: true },
        { size: "9x12 ft", price: "1380.00", weight: "29", oversized: true },
      ],
      customSize: true,
    },
    {
      title: "Blush Bloom Floral Rug",
      sku: "TTR-BLUSH",
      image: ["floral-blush"],
      cats: ["floral-rugs"],
      shape: "Rectangle",
      colors: ["Pink", "Mustard", "Green"],
      material: "Indian Wool",
      style: "Floral",
      rooms: ["Bedroom", "Nursery"],
      availability: "READY_TO_SHIP",
      flags: { newArrival: true },
      desc: "Softly sculpted blooms in blush and mustard on a warm ivory ground.",
      variants: [
        { size: "3x5 ft", price: "230.00", stock: 6, weight: "4.5" },
        { size: "5x8 ft", price: "480.00", stock: 0, weight: "11" },
      ],
    },
    {
      title: "Midnight Tide Abstract Rug",
      sku: "TTR-MIDNIGHT",
      image: ["abstract-navy"],
      cats: ["modern-abstract-rugs", "luxury-wool-rugs"],
      shape: "Rectangle",
      colors: ["Navy", "Blue", "Mustard"],
      material: "Wool & Viscose",
      style: "Modern Abstract",
      rooms: ["Living Room", "Office"],
      availability: "MADE_TO_ORDER",
      flags: { bestSeller: true },
      desc: "Deep navy with tidal blue and a golden horizon — dramatic yet calm.",
      variants: [
        { size: "5x8 ft", price: "590.00", weight: "11" },
        { size: "6x9 ft", price: "760.00", weight: "15" },
        { size: "9x12 ft", price: "1450.00", weight: "29", oversized: true },
      ],
    },
    {
      title: "Little Cloud Kids Rug",
      sku: "TTR-CLOUD",
      image: ["kids-cloud"],
      cats: ["animal-shape-rugs", "irregular-shape-rugs"],
      shape: "Animal Shape",
      colors: ["Ivory", "Pink"],
      material: "Acrylic",
      style: "Kids",
      rooms: ["Nursery", "Kids Room"],
      availability: "READY_TO_SHIP",
      desc: "A smiling cloud-shaped rug, soft underfoot and easy to care for.",
      variants: [{ size: "3x4 ft", price: "180.00", stock: 8, weight: "3" }],
    },
    {
      title: "Solstice Geometric Rug",
      sku: "TTR-SOLSTICE",
      image: ["geometric-mustard"],
      cats: ["geometric-rugs", "modern-abstract-rugs"],
      shape: "Rectangle",
      colors: ["Mustard", "Charcoal", "Terracotta"],
      material: "New Zealand Wool",
      style: "Geometric",
      rooms: ["Living Room", "Dining Room"],
      availability: "MADE_TO_ORDER",
      desc: "Bold triangles in mustard and charcoal with a terracotta accent.",
      variants: [
        { size: "5x8 ft", price: "540.00", weight: "11" },
        { size: "8x10 ft", price: "990.00", weight: "22", oversized: true },
      ],
    },
  ];

  for (const p of products) {
    const slug = p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const prices = p.variants.map((v) => Number(v.price));
    const discountPct = Math.max(0, ...p.variants.map((v) => (v.compareAt ? Math.round((1 - Number(v.price) / Number(v.compareAt)) * 100) : 0)));
    const product = await db.product.create({
      data: {
        title: p.title,
        slug,
        sku: p.sku,
        shortDescription: p.desc,
        description: `${p.desc}\n\nEach rug is hand-tufted by artisans in India: the design is drawn onto a cotton cloth, tufted yarn by yarn with a hand-held tufting gun, then sheared and carved by hand to bring out every contour. A cotton backing is applied and the edges are finished by hand.${SAMPLE_NOTE}`,
        specifications: [
          { label: "Construction", value: "Hand-tufted" },
          { label: "Pile", value: "Cut & loop, hand-carved" },
          { label: "Origin", value: "Handmade in India" },
        ],
        material: p.material,
        shape: p.shape,
        style: p.style,
        colors: p.colors,
        rooms: p.rooms,
        pileHeight: "12–14 mm",
        backing: "Cotton cloth with felt-free latex finish",
        craftsmanship: "Hand-tufted, sheared and hand-carved by artisans in India.",
        careInstructions: "Vacuum regularly without a beater bar. Blot spills immediately with a clean, dry cloth. Professional rug cleaning recommended. Rotate every few months for even wear.",
        weightKg: p.variants[0].weight,
        availability: p.availability,
        productionDays: p.availability === "MADE_TO_ORDER" ? 21 : 3,
        status: "ACTIVE",
        publishedAt: new Date(),
        featured: p.flags?.featured ?? false,
        bestSeller: p.flags?.bestSeller ?? false,
        newArrival: p.flags?.newArrival ?? false,
        allowCustomSize: p.customSize ?? false,
        shippingProfileId: profiles.standard,
        minPrice: Math.min(...prices).toFixed(2),
        maxPrice: Math.max(...prices).toFixed(2),
        maxDiscountPercent: discountPct,
        inStock: p.availability === "MADE_TO_ORDER" || p.variants.some((v) => (v.stock ?? 0) > 0),
        seoTitle: `${p.title} | Handmade Hand-Tufted Rug`,
        seoDescription: p.desc,
        images: { create: p.image.map((name, i) => ({ url: img(name), alt: `${p.title} — illustrative placeholder`, sortOrder: i, isPrimary: i === 0 })) },
        categories: { create: p.cats.map((slug) => ({ categoryId: cats[slug] })) },
        tags: { create: [{ name: "handmade" }, { name: "hand-tufted" }, { name: p.style.toLowerCase() }] },
      },
    });
    for (const [i, v] of p.variants.entries()) {
      const tracked = p.availability === "READY_TO_SHIP";
      await db.productVariant.create({
        data: {
          productId: product.id,
          sku: `${p.sku}-${v.size.replace(/[^0-9a-z]+/gi, "").toUpperCase()}`,
          name: v.size,
          size: v.size,
          price: v.price,
          compareAtPrice: v.compareAt ?? null,
          weightKg: v.weight,
          sortOrder: i,
          inventory: {
            create: {
              trackInventory: tracked,
              quantity: tracked ? v.stock ?? 0 : 0,
              lowStockThreshold: 1,
              transactions: tracked ? { create: { change: v.stock ?? 0, quantityAfter: v.stock ?? 0, reason: "INITIAL" } } : undefined,
            },
          },
        },
      });
      if (v.oversized) await db.product.update({ where: { id: product.id }, data: { shippingProfileId: profiles.oversized } });
    }
  }
}

async function seedPromotions(cats: Record<string, string>) {
  const coupons = [
    { code: "WELCOME10", description: "10% off your first order", type: "PERCENTAGE" as const, value: "10", firstOrderOnly: true, perCustomerLimit: 1 },
    { code: "RUG20", description: "20% off orders over $400 (max $150)", type: "PERCENTAGE" as const, value: "20", minSubtotal: "400.00", maxDiscount: "150.00", perCustomerLimit: 1 },
    { code: "FREESHIP", description: "Free shipping on orders over $300", type: "FREE_SHIPPING" as const, value: "0", minSubtotal: "300.00", perCustomerLimit: 2 },
    {
      code: "HOLIDAY25",
      description: "25% off — holiday season (inactive until scheduled)",
      type: "PERCENTAGE" as const,
      value: "25",
      active: false,
      usageLimit: 100,
      perCustomerLimit: 1,
    },
  ];
  for (const c of coupons) {
    await db.coupon.upsert({ where: { code: c.code }, update: {}, create: { ...c } });
  }

  if ((await db.saleCampaign.count()) === 0) {
    const now = new Date();
    await db.saleCampaign.create({
      data: {
        name: "Winter Geometric Sale",
        slug: "winter-geometric-sale",
        headline: "15% off geometric rugs",
        description: "Our winter edit of geometric rugs, for a limited time.",
        promoMessage: "Winter Sale — 15% off all geometric rugs",
        startsAt: now,
        endsAt: new Date(now.getTime() + 14 * 86400_000),
        status: "ACTIVE",
        bannerImageUrl: img("geometric-arches"),
        discounts: {
          create: {
            name: "Winter Geometric 15%",
            valueType: "PERCENTAGE",
            value: "15",
            scope: "CATEGORIES",
            categories: { create: { categoryId: cats["geometric-rugs"] } },
          },
        },
      },
    });
  }

  if ((await db.banner.count()) === 0) {
    await db.banner.createMany({
      data: [
        { placement: "ANNOUNCEMENT", title: "Free worldwide express shipping on orders over $600", active: true },
        {
          placement: "HERO",
          title: "Handcrafted Rugs. Timeless Spaces.",
          subtitle: "Hand-tufted in India from fine wool — shaped, carved and finished by hand.",
          imageUrl: img("hero"),
          ctaLabel: "Shop Now",
          ctaHref: "/shop",
        },
      ],
    });
  }
}

async function seedContent() {
  for (const p of pages) {
    await db.pageContent.upsert({ where: { slug: p.slug }, update: {}, create: p });
  }
  if ((await db.faqItem.count()) === 0) {
    await db.faqItem.createMany({ data: faqs.map((f, i) => ({ ...f, sortOrder: i })) });
  }
}

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.log("ℹ ADMIN_EMAIL / ADMIN_PASSWORD not set — skipping admin account. Use `npm run admin:create`.");
    return;
  }
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    await db.user.update({ where: { id: existing.id }, data: { role: "ADMIN" } });
    console.log(`✓ ${email} promoted to ADMIN`);
    return;
  }
  const id = randomUUID();
  await db.user.create({
    data: {
      id,
      email,
      name: process.env.ADMIN_NAME ?? "Store Admin",
      emailVerified: true,
      role: "ADMIN",
      accounts: { create: { id: randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(password) } },
    },
  });
  console.log(`✓ Admin account created: ${email}`);
}

async function main() {
  await seedSettings();
  const cats = await seedCategories();
  const profiles = await seedShipping();
  const samples = (process.env.SEED_SAMPLE_DATA ?? (process.env.NODE_ENV === "production" ? "false" : "true")) === "true";
  if (samples) {
    await seedProducts(cats, profiles);
    await seedPromotions(cats);
  } else {
    console.log("ℹ SEED_SAMPLE_DATA is not true — skipping sample products, coupons and campaign.");
  }
  await seedContent();
  await seedAdmin();
  console.log("✓ Seed complete");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
