import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { toCents } from "@/lib/money";
import { calculatePricing, salePercent, type AutoDiscount } from "@/lib/pricing/engine";
import { loadActiveDiscounts } from "@/lib/pricing/load";
import type { Prisma } from "@/generated/prisma/client";

export const PAGE_SIZE = 12;

export const SORTS = {
  featured: "Featured",
  newest: "Newest",
  best: "Best selling",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  discount: "Highest discount",
} as const;
export type SortKey = keyof typeof SORTS;

export interface CatalogFilters {
  q?: string;
  category?: string;
  shape?: string[];
  color?: string[];
  material?: string[];
  size?: string[];
  room?: string[];
  style?: string[];
  min?: number; // base cents
  max?: number; // base cents
  availability?: "READY_TO_SHIP" | "MADE_TO_ORDER";
  sale?: boolean;
  ids?: string[];
  sort?: SortKey;
  page?: number;
  pageSize?: number;
}

const list = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v : v ? v.split(",") : []).map((s) => s.trim()).filter(Boolean).slice(0, 20);

/** Parses URL search params into filters. Price bounds are given in the display currency. */
export function parseFilters(sp: Record<string, string | string[] | undefined>, rate = 1): CatalogFilters {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined));
  const num = (k: string) => {
    const n = Number(one(k));
    return Number.isFinite(n) && n > 0 ? Math.round((n * 100) / rate) : undefined;
  };
  const sort = one("sort") as SortKey | undefined;
  const availability = one("availability");
  return {
    q: one("q")?.slice(0, 100),
    category: one("category"),
    shape: list(sp.shape),
    color: list(sp.color),
    material: list(sp.material),
    size: list(sp.size),
    room: list(sp.room),
    style: list(sp.style),
    min: num("min"),
    max: num("max"),
    availability: availability === "ready" ? "READY_TO_SHIP" : availability === "made" ? "MADE_TO_ORDER" : undefined,
    sale: one("sale") === "1",
    sort: sort && sort in SORTS ? sort : "featured",
    page: Math.max(1, Number(one("page")) || 1),
  };
}

export const publishedWhere: Prisma.ProductWhereInput = { status: "ACTIVE", deletedAt: null };

async function discountedProductWhere(discounts: AutoDiscount[]): Promise<Prisma.ProductWhereInput[]> {
  const or: Prisma.ProductWhereInput[] = [{ maxDiscountPercent: { gt: 0 } }];
  const generic = discounts.filter((d) => d.customerEligibility === "ALL" && d.valueType !== "BUY_X_GET_Y");
  if (generic.some((d) => d.scope === "STOREWIDE")) return [{}];
  const productIds = generic.filter((d) => d.scope === "PRODUCTS").flatMap((d) => d.productIds);
  const categoryIds = generic.filter((d) => d.scope === "CATEGORIES").flatMap((d) => d.categoryIds);
  if (productIds.length) or.push({ id: { in: productIds } });
  if (categoryIds.length) or.push({ categories: { some: { categoryId: { in: categoryIds } } } });
  return or;
}

export async function categoryWithDescendants(slug: string) {
  const category = await db.category.findFirst({ where: { slug, deletedAt: null, published: true } });
  if (!category) return null;
  const all = await db.category.findMany({ where: { deletedAt: null }, select: { id: true, parentId: true } });
  const ids = new Set([category.id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of all) if (c.parentId && ids.has(c.parentId) && !ids.has(c.id)) {
      ids.add(c.id);
      grew = true;
    }
  }
  return { category, ids: [...ids] };
}

export const productCardInclude = {
  images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 2 },
  variants: { where: { active: true }, orderBy: [{ sortOrder: "asc" }], include: { inventory: true } },
  categories: { select: { categoryId: true } },
} satisfies Prisma.ProductInclude;

export type ProductWithCard = Prisma.ProductGetPayload<{ include: typeof productCardInclude }>;

export interface CardPricing {
  price: number; // base cents (lowest variant, after automatic discount)
  compareAt: number | null;
  percent: number;
  hasRange: boolean;
  discountName: string | null;
}

/** Display pricing for a product card: lowest active variant, with public automatic discounts applied. */
export function cardPricing(product: ProductWithCard, discounts: AutoDiscount[]): CardPricing {
  const publicDiscounts = discounts.filter((d) => d.customerEligibility === "ALL" && d.valueType !== "BUY_X_GET_Y" && d.minSubtotal == null);
  let best: CardPricing | null = null;
  for (const v of product.variants) {
    const unit = toCents(v.price);
    const result = calculatePricing({
      lines: [{ key: v.id, productId: product.id, variantId: v.id, categoryIds: product.categories.map((c) => c.categoryId), unitPrice: unit, quantity: 1 }],
      discounts: publicDiscounts,
      customer: { isRegistered: false, isFirstOrder: false },
    });
    const price = result.total;
    const compare = v.compareAtPrice ? toCents(v.compareAtPrice) : null;
    const reference = price < unit ? Math.max(unit, compare ?? 0) : compare;
    const candidate: CardPricing = {
      price,
      compareAt: reference && reference > price ? reference : null,
      percent: salePercent(price, reference),
      hasRange: product.variants.length > 1,
      discountName: result.appliedDiscounts[0]?.name ?? null,
    };
    if (!best || candidate.price < best.price) best = candidate;
  }
  return best ?? { price: toCents(product.minPrice), compareAt: null, percent: 0, hasRange: false, discountName: null };
}

export const getActiveDiscounts = cache(() => loadActiveDiscounts());

export async function listProducts(filters: CatalogFilters) {
  const discounts = await getActiveDiscounts();
  const and: Prisma.ProductWhereInput[] = [publishedWhere];
  if (filters.q) {
    const q = filters.q;
    and.push({
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { shortDescription: { contains: q, mode: "insensitive" } },
        { style: { contains: q, mode: "insensitive" } },
        { material: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
        { tags: { some: { name: { contains: q.toLowerCase() } } } },
        { colors: { has: q.charAt(0).toUpperCase() + q.slice(1).toLowerCase() } },
      ],
    });
  }
  if (filters.category) {
    const cat = await categoryWithDescendants(filters.category);
    and.push(cat ? { categories: { some: { categoryId: { in: cat.ids } } } } : { id: "__none__" });
  }
  if (filters.shape?.length) and.push({ shape: { in: filters.shape } });
  if (filters.color?.length) and.push({ colors: { hasSome: filters.color } });
  if (filters.material?.length) and.push({ material: { in: filters.material } });
  if (filters.style?.length) and.push({ style: { in: filters.style } });
  if (filters.room?.length) and.push({ rooms: { hasSome: filters.room } });
  if (filters.size?.length) and.push({ variants: { some: { active: true, size: { in: filters.size } } } });
  if (filters.min != null) and.push({ minPrice: { gte: (filters.min / 100).toFixed(2) } });
  if (filters.max != null) and.push({ minPrice: { lte: (filters.max / 100).toFixed(2) } });
  if (filters.availability) and.push({ availability: filters.availability });
  if (filters.ids) and.push({ id: { in: filters.ids } });
  if (filters.sale) and.push({ OR: await discountedProductWhere(discounts) });

  const orderBy: Prisma.ProductOrderByWithRelationInput[] = {
    featured: [{ featured: "desc" as const }, { bestSeller: "desc" as const }, { createdAt: "desc" as const }],
    newest: [{ publishedAt: { sort: "desc" as const, nulls: "last" as const } }, { createdAt: "desc" as const }],
    best: [{ salesCount: "desc" as const }, { bestSeller: "desc" as const }],
    "price-asc": [{ minPrice: "asc" as const }],
    "price-desc": [{ minPrice: "desc" as const }],
    discount: [{ maxDiscountPercent: "desc" as const }, { minPrice: "asc" as const }],
  }[filters.sort ?? "featured"];

  const pageSize = filters.pageSize ?? PAGE_SIZE;
  const page = filters.page ?? 1;
  const where = { AND: and };
  const [total, products] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({ where, orderBy: [...orderBy, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize, include: productCardInclude }),
  ]);
  return {
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    products: products.map((p) => ({ product: p, pricing: cardPricing(p, discounts) })),
  };
}

export async function productsByFlag(flag: "featured" | "bestSeller" | "newArrival", take = 8) {
  const discounts = await getActiveDiscounts();
  const products = await db.product.findMany({
    where: { ...publishedWhere, [flag]: true },
    orderBy: flag === "newArrival" ? { publishedAt: "desc" } : { salesCount: "desc" },
    take,
    include: productCardInclude,
  });
  return products.map((p) => ({ product: p, pricing: cardPricing(p, discounts) }));
}

export async function productsByIds(ids: string[]) {
  if (!ids.length) return [];
  const discounts = await getActiveDiscounts();
  const products = await db.product.findMany({ where: { ...publishedWhere, id: { in: ids } }, include: productCardInclude });
  const order = new Map(ids.map((id, i) => [id, i]));
  return products
    .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
    .map((p) => ({ product: p, pricing: cardPricing(p, discounts) }));
}

export async function getFacets() {
  const [shapes, materials, styles, sizes, colorRows, roomRows, price] = await Promise.all([
    db.product.groupBy({ by: ["shape"], where: publishedWhere, _count: true }),
    db.product.groupBy({ by: ["material"], where: publishedWhere, _count: true }),
    db.product.groupBy({ by: ["style"], where: publishedWhere, _count: true }),
    db.productVariant.groupBy({ by: ["size"], where: { active: true, product: publishedWhere }, _count: true }),
    db.product.findMany({ where: publishedWhere, select: { colors: true } }),
    db.product.findMany({ where: publishedWhere, select: { rooms: true } }),
    db.product.aggregate({ where: publishedWhere, _min: { minPrice: true }, _max: { maxPrice: true } }),
  ]);
  const tally = (rows: string[][]) => {
    const m = new Map<string, number>();
    rows.flat().forEach((c) => m.set(c, (m.get(c) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, count }));
  };
  const clean = <T extends { _count: number }>(rows: T[], key: keyof T) =>
    rows
      .filter((r) => r[key])
      .map((r) => ({ value: String(r[key]), count: r._count }))
      .sort((a, b) => a.value.localeCompare(b.value, undefined, { numeric: true }));
  return {
    shapes: clean(shapes, "shape"),
    materials: clean(materials, "material"),
    styles: clean(styles, "style"),
    sizes: clean(sizes, "size"),
    colors: tally(colorRows.map((r) => r.colors)),
    rooms: tally(roomRows.map((r) => r.rooms)),
    priceMin: toCents(price._min.minPrice ?? 0),
    priceMax: toCents(price._max.maxPrice ?? 0),
  };
}

export const getNavCategories = cache(async () =>
  db.category.findMany({
    where: { deletedAt: null, published: true, parentId: null },
    orderBy: { sortOrder: "asc" },
    include: { children: { where: { deletedAt: null, published: true }, orderBy: { sortOrder: "asc" } } },
  }),
);

/** Recompute denormalised product fields after variant/inventory changes. */
export async function refreshProductAggregates(productId: string, client: Pick<typeof db, "product" | "productVariant"> = db) {
  const variants = await client.productVariant.findMany({ where: { productId, active: true }, include: { inventory: true } });
  const product = await client.product.findUnique({ where: { id: productId }, select: { availability: true } });
  if (!product) return;
  const prices = variants.map((v) => toCents(v.price));
  const percents = variants.map((v) => salePercent(toCents(v.price), v.compareAtPrice ? toCents(v.compareAtPrice) : null));
  const inStock =
    product.availability === "MADE_TO_ORDER" ||
    variants.some((v) => !v.inventory || !v.inventory.trackInventory || v.inventory.allowBackorder || v.inventory.quantity - v.inventory.reserved > 0);
  await client.product.update({
    where: { id: productId },
    data: {
      minPrice: prices.length ? (Math.min(...prices) / 100).toFixed(2) : "0",
      maxPrice: prices.length ? (Math.max(...prices) / 100).toFixed(2) : "0",
      maxDiscountPercent: percents.length ? Math.max(...percents) : 0,
      inStock,
    },
  });
}
