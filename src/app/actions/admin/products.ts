"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { f, splitList } from "@/lib/admin-form";
import { logAdmin } from "@/lib/audit";
import { refreshProductAggregates } from "@/lib/catalog";
import { setStock } from "@/lib/inventory";
import { slugify } from "@/lib/utils";
import { UserFacingError, type ActionResult } from "@/lib/action";
import { guarded, idSchema, parseForm } from "./_guard";

async function uniqueSlug(base: string, excludeId?: string) {
  const root = slugify(base) || "rug";
  let slug = root;
  for (let i = 2; ; i++) {
    const hit = await db.product.findFirst({ where: { slug, ...(excludeId && { id: { not: excludeId } }) }, select: { id: true } });
    if (!hit) return slug;
    slug = `${root}-${i}`;
  }
}

function parseSpecs(text: string): { label: string; value: string }[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf(":");
      return i > 0 ? { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() } : { label: l, value: "" };
    })
    .slice(0, 40);
}

const productSchema = z.object({
  id: f.optStr(64),
  title: f.str(200).pipe(z.string().min(2, "Title is required")),
  slug: f.slug(),
  sku: f.str(64).pipe(z.string().min(2, "SKU is required").regex(/^[A-Za-z0-9._-]+$/, "SKU may contain letters, numbers, dots, dashes")),
  shortDescription: f.optStr(400),
  description: f.text(20_000),
  specifications: f.text(5000),
  material: f.optStr(120),
  shape: f.optStr(60),
  style: f.optStr(60),
  colors: f.list(),
  rooms: f.list(),
  tags: f.text(1000),
  categories: f.list(),
  pileHeight: f.optStr(60),
  backing: f.optStr(120),
  dimensions: f.optStr(200),
  craftsmanship: f.optStr(4000),
  careInstructions: f.optStr(4000),
  weightKg: f.money(),
  availability: z.enum(["READY_TO_SHIP", "MADE_TO_ORDER"]),
  productionDays: f.int(0, 365),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]),
  featured: f.bool(),
  bestSeller: f.bool(),
  newArrival: f.bool(),
  allowCustomSize: f.bool(),
  shippingProfileId: f.optStr(64),
  seoTitle: f.optStr(160),
  seoDescription: f.optStr(320),
  // Only on create: the first variant
  price: f.optMoney(),
  compareAtPrice: f.optMoney(),
  stock: f.optInt(0, 100000),
  // Only on create: photos uploaded on the "New product" page, as JSON (display order).
  images: z.string().max(40_000).optional(),
  // Only on create: sizes & prices table, as JSON.
  sizes: z.string().max(20_000).optional(),
});

const MONEY = /^\d{1,9}(\.\d{1,2})?$/;
const newSizeInput = z.object({
  size: z.string().trim().min(1, "Every row needs a size").max(60),
  price: z.string().trim().regex(MONEY, "Enter prices like 120 or 120.50"),
  compareAtPrice: z.string().trim().refine((v) => v === "" || MONEY.test(v), "Enter compare-at prices like 150 or 150.50"),
  stock: z.string().trim().refine((v) => v === "" || /^\d{1,6}$/.test(v), "Stock must be a whole number"),
});

/** Validates the "Sizes & prices" table from the New product form. */
function parseSizes(json: string | undefined): { ok: true; sizes: { size: string; price: string; compareAtPrice: string | null; stock: number }[] } | { ok: false; error: string } {
  let raw: unknown;
  try { raw = JSON.parse(json ?? "[]"); } catch { return { ok: false, error: "Add at least one size with a price." }; }
  const parsed = z.array(newSizeInput).min(1, "Add at least one size with a price.").max(30, "A product can have up to 30 sizes.").safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the sizes and prices." };
  const seen = new Set<string>();
  const sizes = [];
  for (const r of parsed.data) {
    const key = r.size.toLowerCase();
    if (seen.has(key)) return { ok: false, error: `The size “${r.size}” is listed twice.` };
    seen.add(key);
    if (Number(r.price) <= 0) return { ok: false, error: `Enter a price for ${r.size}.` };
    if (r.compareAtPrice && Number(r.compareAtPrice) <= Number(r.price)) return { ok: false, error: `Compare-at price for ${r.size} must be higher than its price.` };
    sizes.push({ size: r.size, price: r.price, compareAtPrice: r.compareAtPrice || null, stock: r.stock ? Number(r.stock) : 0 });
  }
  return { ok: true, sizes };
}

/** Variant SKUs: PRODUCTSKU-5X8FT etc., unique within the product. */
function variantSkus(productSku: string, sizes: string[]) {
  const used = new Set<string>();
  return sizes.map((s) => {
    const base = `${productSku}-${slugify(s).toUpperCase().replace(/[^A-Z0-9]+/g, "") || "SIZE"}`.slice(0, 60);
    let sku = base;
    for (let i = 2; used.has(sku); i++) sku = `${base}-${i}`;
    used.add(sku);
    return sku;
  });
}

export async function saveProduct(fd: FormData): Promise<ActionResult<{ id?: string; redirect?: string }>> {
  return guarded(async (user) => {
    const p = parseForm(productSchema, fd);
    if (!p.ok) return p.result;
    const d = p.data;
    let sizes: Extract<ReturnType<typeof parseSizes>, { ok: true }>["sizes"] = [];
    if (!d.id) {
      if (d.sizes !== undefined) {
        const s = parseSizes(d.sizes);
        if (!s.ok) return { ok: false, error: s.error };
        sizes = s.sizes;
      } else if (d.price) {
        // Older single-price form submission.
        if (d.compareAtPrice && Number(d.compareAtPrice) <= Number(d.price)) return { ok: false, error: "Compare-at price must be higher than the price." };
        sizes = [{ size: d.dimensions ?? "Standard", price: d.price, compareAtPrice: d.compareAtPrice, stock: d.stock ?? 0 }];
      } else {
        return { ok: false, error: "Add at least one size with a price." };
      }
    }
    let newImages: z.infer<typeof newImageInput>[] = [];
    if (!d.id && d.images) {
      let raw: unknown;
      try { raw = JSON.parse(d.images); } catch { raw = null; }
      const parsed = z.array(newImageInput).max(20).safeParse(raw);
      if (!parsed.success) return { ok: false, error: "Some photos are invalid. Remove them and upload again." };
      newImages = parsed.data;
    }
    const slug = await uniqueSlug(d.slug ?? d.title, d.id ?? undefined);
    const categoryIds = (await db.category.findMany({ where: { id: { in: d.categories } }, select: { id: true } })).map((c) => c.id);
    const tags = splitList(d.tags).slice(0, 30);
    const data = {
      title: d.title,
      slug,
      sku: d.sku.toUpperCase(),
      shortDescription: d.shortDescription,
      description: d.description,
      specifications: parseSpecs(d.specifications),
      material: d.material,
      shape: d.shape,
      style: d.style,
      colors: d.colors,
      rooms: d.rooms,
      pileHeight: d.pileHeight,
      backing: d.backing,
      dimensions: d.dimensions,
      craftsmanship: d.craftsmanship,
      careInstructions: d.careInstructions,
      weightKg: d.weightKg,
      availability: d.availability,
      productionDays: d.productionDays,
      status: d.status,
      featured: d.featured,
      bestSeller: d.bestSeller,
      newArrival: d.newArrival,
      allowCustomSize: d.allowCustomSize,
      shippingProfileId: d.shippingProfileId,
      seoTitle: d.seoTitle,
      seoDescription: d.seoDescription,
    };

    const id = await db.$transaction(async (tx) => {
      if (d.id) {
        const existing = await tx.product.findUniqueOrThrow({ where: { id: d.id } });
        await tx.product.update({
          where: { id: d.id },
          data: { ...data, publishedAt: d.status === "ACTIVE" && !existing.publishedAt ? new Date() : undefined },
        });
        await tx.productCategory.deleteMany({ where: { productId: d.id } });
        await tx.productTag.deleteMany({ where: { productId: d.id } });
        await tx.productCategory.createMany({ data: categoryIds.map((categoryId) => ({ productId: d.id!, categoryId })) });
        await tx.productTag.createMany({ data: tags.map((name) => ({ productId: d.id!, name })) });
        return d.id;
      }
      const created = await tx.product.create({
        data: {
          ...data,
          publishedAt: d.status === "ACTIVE" ? new Date() : null,
          categories: { create: categoryIds.map((categoryId) => ({ categoryId })) },
          tags: { create: tags.map((name) => ({ name })) },
          images: {
            create: newImages.map((img, i) => ({
              url: img.url,
              publicId: img.publicId,
              width: img.width,
              height: img.height,
              alt: img.alt || d.title,
              sortOrder: i,
              isPrimary: i === 0,
            })),
          },
          variants: {
            create: (() => {
              const skus = variantSkus(d.sku.toUpperCase(), sizes.map((s) => s.size));
              return sizes.map((s, i) => ({
                sku: skus[i],
                name: s.size,
                size: s.size,
                price: s.price,
                compareAtPrice: s.compareAtPrice,
                sortOrder: i,
                inventory: { create: { quantity: s.stock, trackInventory: d.availability === "READY_TO_SHIP" } },
              }));
            })(),
          },
        },
      });
      return created.id;
    });
    await refreshProductAggregates(id);
    await logAdmin(user.id, d.id ? "product.update" : "product.create", "Product", id, { title: d.title, status: d.status });
    return { ok: true, message: d.id ? "Product saved" : "Product created", data: d.id ? undefined : { id, redirect: `/admin/products/${id}` } };
  });
}

const variantSchema = z.object({
  productId: idSchema,
  variantId: f.optStr(64),
  name: f.str(120).pipe(z.string().min(1, "Name is required")),
  sku: f.optStr(64).pipe(z.string().min(2).regex(/^[A-Za-z0-9._-]+$/, "Invalid SKU").nullable()),
  size: f.optStr(60),
  color: f.optStr(60),
  price: f.money(),
  compareAtPrice: f.optMoney(),
  weightKg: f.optMoney(),
  productionDays: f.optInt(0, 365),
  sortOrder: f.int(0, 1000).default(0),
  active: f.bool(),
  quantity: f.int(0, 100000),
  lowStockThreshold: f.int(0, 10000),
  trackInventory: f.bool(),
  allowBackorder: f.bool(),
  stockNote: f.optStr(200),
});

export async function saveVariant(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(variantSchema, fd);
    if (!p.ok) return p.result;
    const d = p.data;
    if (d.compareAtPrice && Number(d.compareAtPrice) <= Number(d.price)) return { ok: false, error: "Compare-at price must be higher than the price." };
    let sku = d.sku?.toUpperCase();
    if (!sku) {
      // Generate PRODUCTSKU-5X8FT, adding -2, -3… if taken.
      const product = await db.product.findUniqueOrThrow({ where: { id: d.productId }, select: { sku: true } });
      const [base] = variantSkus(product.sku, [d.size ?? d.name]);
      sku = base;
      for (let i = 2; await db.productVariant.findFirst({ where: { sku, ...(d.variantId && { id: { not: d.variantId } }) }, select: { id: true } }); i++) sku = `${base}-${i}`;
    }
    const data = {
      name: d.name,
      sku,
      size: d.size ?? d.name,
      color: d.color,
      price: d.price,
      compareAtPrice: d.compareAtPrice,
      weightKg: d.weightKg,
      productionDays: d.productionDays,
      sortOrder: d.sortOrder,
      active: d.active,
    };
    await db.$transaction(async (tx) => {
      const variant = d.variantId
        ? await tx.productVariant.update({ where: { id: d.variantId, productId: d.productId }, data })
        : await tx.productVariant.create({ data: { ...data, productId: d.productId } });
      const inv = await tx.inventory.upsert({
        where: { variantId: variant.id },
        create: { variantId: variant.id, quantity: 0, trackInventory: d.trackInventory, allowBackorder: d.allowBackorder, lowStockThreshold: d.lowStockThreshold },
        update: { trackInventory: d.trackInventory, allowBackorder: d.allowBackorder, lowStockThreshold: d.lowStockThreshold },
      });
      await setStock(tx, inv.id, d.quantity, user.id, d.stockNote ?? (d.variantId ? "Updated from product editor" : "Initial stock"));
    });
    await refreshProductAggregates(d.productId);
    await logAdmin(user.id, d.variantId ? "variant.update" : "variant.create", "Product", d.productId, { sku: data.sku, price: d.price, quantity: d.quantity });
    return { ok: true, message: d.variantId ? "Variant saved" : "Variant added" };
  });
}

export async function deleteVariant(productId: string, variantId: string) {
  return guarded(async (user) => {
    const [count, ordered] = await Promise.all([
      db.productVariant.count({ where: { productId } }),
      db.orderItem.count({ where: { variantId } }),
    ]);
    if (count <= 1) throw new UserFacingError("A product needs at least one variant.");
    if (ordered > 0) {
      await db.productVariant.update({ where: { id: variantId, productId }, data: { active: false } });
    } else {
      await db.productVariant.delete({ where: { id: variantId, productId } });
    }
    await refreshProductAggregates(productId);
    await logAdmin(user.id, "variant.delete", "Product", productId, { variantId, deactivatedOnly: ordered > 0 });
    return { ok: true, message: ordered > 0 ? "Variant has past orders, so it was deactivated" : "Variant deleted" };
  });
}

export async function duplicateProduct(productId: string) {
  return guarded(async (user) => {
    const src = await db.product.findUniqueOrThrow({ where: { id: productId }, include: { variants: { include: { inventory: true } }, images: true, categories: true, tags: true } });
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const { id: _id, createdAt: _c, updatedAt: _u, publishedAt: _p, deletedAt: _d, variants, images, categories, tags, salesCount: _s, ratingAvg: _r, ratingCount: _rc, ...rest } = src;
    void [_id, _c, _u, _p, _d, _s, _r, _rc];
    const copy = await db.product.create({
      data: {
        ...rest,
        specifications: rest.specifications ?? [],
        title: `${src.title} (copy)`,
        slug: await uniqueSlug(`${src.slug}-copy`),
        sku: `${src.sku}-${suffix}`,
        status: "DRAFT",
        variants: {
          create: variants.map((v) => ({
            sku: `${v.sku}-${suffix}`, name: v.name, size: v.size, color: v.color, price: v.price, compareAtPrice: v.compareAtPrice,
            weightKg: v.weightKg, productionDays: v.productionDays, sortOrder: v.sortOrder, active: v.active,
            inventory: { create: { quantity: 0, trackInventory: v.inventory?.trackInventory ?? true, allowBackorder: v.inventory?.allowBackorder ?? false, lowStockThreshold: v.inventory?.lowStockThreshold ?? 2 } },
          })),
        },
        images: { create: images.map((i) => ({ url: i.url, publicId: i.publicId, alt: i.alt, width: i.width, height: i.height, sortOrder: i.sortOrder, isPrimary: i.isPrimary })) },
        categories: { create: categories.map((c) => ({ categoryId: c.categoryId })) },
        tags: { create: tags.map((t) => ({ name: t.name })) },
      },
    });
    await refreshProductAggregates(copy.id);
    await logAdmin(user.id, "product.duplicate", "Product", copy.id, { from: productId });
    return { ok: true, message: "Duplicated as a draft (stock starts at 0)", data: { redirect: `/admin/products/${copy.id}` } };
  });
}

export async function deleteProduct(productId: string) {
  return guarded(async (user) => {
    // Soft delete keeps order history and reviews intact.
    await db.product.update({ where: { id: productId }, data: { deletedAt: new Date(), status: "ARCHIVED", featured: false } });
    await logAdmin(user.id, "product.delete", "Product", productId);
    return { ok: true, message: "Product deleted" };
  });
}

const bulkSchema = z.object({
  ids: z.array(idSchema).min(1, "Select at least one product").max(200),
  op: z.enum(["publish", "draft", "archive", "feature", "unfeature", "delete", "category"]),
  categoryId: f.optStr(64),
});

export async function bulkProducts(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(bulkSchema, fd);
    if (!p.ok) return p.result;
    const { ids, op, categoryId } = p.data;
    const where = { id: { in: ids }, deletedAt: null };
    switch (op) {
      case "publish":
        await db.product.updateMany({ where, data: { status: "ACTIVE" } });
        await db.product.updateMany({ where: { ...where, publishedAt: null }, data: { publishedAt: new Date() } });
        break;
      case "draft": await db.product.updateMany({ where, data: { status: "DRAFT" } }); break;
      case "archive": await db.product.updateMany({ where, data: { status: "ARCHIVED" } }); break;
      case "feature": await db.product.updateMany({ where, data: { featured: true } }); break;
      case "unfeature": await db.product.updateMany({ where, data: { featured: false } }); break;
      case "delete": await db.product.updateMany({ where, data: { deletedAt: new Date(), status: "ARCHIVED", featured: false } }); break;
      case "category":
        if (!categoryId) return { ok: false, error: "Choose a category" };
        await db.productCategory.createMany({ data: ids.map((productId) => ({ productId, categoryId })), skipDuplicates: true });
        break;
    }
    await logAdmin(user.id, `product.bulk.${op}`, "Product", null, { ids, categoryId });
    return { ok: true, message: `Updated ${ids.length} product${ids.length === 1 ? "" : "s"}` };
  });
}

// ── Images ────────────────────────────────────────────────────────────────

const imageInput = z.object({
  // Only URLs produced by our upload endpoint (Cloudinary, or the local dev fallback).
  url: z.string().max(1000).refine((u) => u.startsWith("https://res.cloudinary.com/") || (process.env.NODE_ENV !== "production" && /^\/uploads\/[a-z]+\/[\w.-]+$/.test(u)), "Images must come from the upload service"),
  publicId: z.string().max(300).nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
});

const newImageInput = imageInput.extend({ alt: z.string().max(200).optional() });

export async function addProductImages(productId: string, images: unknown) {
  return guarded(async (user) => {
    const parsed = z.array(imageInput).max(20).safeParse(images);
    if (!parsed.success) return { ok: false, error: "Invalid image data" };
    const product = await db.product.findUniqueOrThrow({ where: { id: productId }, select: { title: true, _count: { select: { images: true } } } });
    const start = product._count.images;
    await db.productImage.createMany({
      data: parsed.data.map((img, i) => ({ ...img, productId, alt: product.title, sortOrder: start + i, isPrimary: start === 0 && i === 0 })),
    });
    await logAdmin(user.id, "product.images.add", "Product", productId, { count: parsed.data.length });
    return { ok: true, message: "Images added" };
  });
}

export async function updateProductImage(fd: FormData) {
  return guarded(async () => {
    const p = parseForm(z.object({ imageId: idSchema, alt: f.optStr(200) }), fd);
    if (!p.ok) return p.result;
    await db.productImage.update({ where: { id: p.data.imageId }, data: { alt: p.data.alt } });
    return { ok: true, message: "Alt text saved" };
  });
}

export async function setPrimaryImage(productId: string, imageId: string) {
  return guarded(async () => {
    await db.$transaction([
      db.productImage.updateMany({ where: { productId }, data: { isPrimary: false } }),
      db.productImage.update({ where: { id: imageId, productId }, data: { isPrimary: true } }),
    ]);
    return { ok: true, message: "Primary image set" };
  });
}

export async function moveImage(productId: string, imageId: string, direction: -1 | 1) {
  return guarded(async () => {
    const imgs = await db.productImage.findMany({ where: { productId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
    const i = imgs.findIndex((x) => x.id === imageId);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= imgs.length) return { ok: true };
    [imgs[i], imgs[j]] = [imgs[j], imgs[i]];
    await db.$transaction(imgs.map((img, idx) => db.productImage.update({ where: { id: img.id }, data: { sortOrder: idx } })));
    return { ok: true, message: "Reordered" };
  });
}

export async function deleteImage(productId: string, imageId: string) {
  return guarded(async (user) => {
    const img = await db.productImage.delete({ where: { id: imageId, productId } });
    if (img.isPrimary) {
      const next = await db.productImage.findFirst({ where: { productId }, orderBy: { sortOrder: "asc" } });
      if (next) await db.productImage.update({ where: { id: next.id }, data: { isPrimary: true } });
    }
    await logAdmin(user.id, "product.images.delete", "Product", productId, { url: img.url });
    return { ok: true, message: "Image removed" };
  });
}

// ── Etsy CSV import ───────────────────────────────────────────────────────

export async function importEtsyCsv(fd: FormData): Promise<ActionResult<{ redirect?: string }>> {
  return guarded(async (user) => {
    const { csvRecords } = await import("@/lib/csv");
    const { mapEtsyRows } = await import("@/lib/etsy-import");
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose the CSV file exported from Etsy." };
    if (file.size > 1_800_000) return { ok: false, error: "The CSV is too large (max ~1.8 MB). Split it into smaller files." };
    const records = csvRecords(await file.text());
    if (!records.length || !("TITLE" in records[0])) return { ok: false, error: "This does not look like an Etsy listings CSV (no TITLE column)." };
    const settings = await db.storeSettings.findUniqueOrThrow({ where: { id: "store" } });
    const rates = Object.fromEntries((await db.currencyRate.findMany()).map((r) => [r.code, Number(r.rate)]));
    const results = mapEtsyRows(records.slice(0, 500), settings.baseCurrency, rates);
    const profile = await db.shippingProfile.findFirst({ where: { isDefault: true } });
    let created = 0;
    let skipped = 0;
    const errors: string[] = [];
    for (const r of results) {
      if (!r.ok) { errors.push(`Row ${r.row}: ${r.error}`); continue; }
      const d = r.draft;
      const slug = await uniqueSlug(d.title);
      if (await db.product.findFirst({ where: { title: d.title, deletedAt: null }, select: { id: true } })) { skipped++; continue; }
      const sku = d.sku && !(await db.product.findUnique({ where: { sku: d.sku } })) ? d.sku : `ETSY-${slug.slice(0, 40).toUpperCase()}`;
      const product = await db.product.create({
        data: {
          title: d.title,
          slug,
          sku,
          description: [d.description, d.variationNote].filter(Boolean).join("\n\n"),
          material: d.material,
          status: "DRAFT",
          availability: d.quantity > 0 ? "READY_TO_SHIP" : "MADE_TO_ORDER",
          shippingProfileId: profile?.id ?? null,
          tags: { create: d.tags.map((name) => ({ name })) },
          images: { create: d.images.map((url, i) => ({ url, alt: d.title, sortOrder: i, isPrimary: i === 0 })) },
          variants: {
            create: {
              sku: `${sku}-STD`,
              name: "Standard",
              price: d.priceBase,
              inventory: { create: { quantity: d.quantity, trackInventory: d.quantity > 0 } },
            },
          },
        },
      });
      await refreshProductAggregates(product.id);
      created++;
    }
    await logAdmin(user.id, "product.import.etsy", "Product", null, { created, skipped, errors: errors.length });
    const msg = `Imported ${created} draft product${created === 1 ? "" : "s"}${skipped ? `, skipped ${skipped} already present` : ""}${errors.length ? `. ${errors.length} row(s) failed: ${errors.slice(0, 3).join("; ")}` : ""}.`;
    return { ok: true, message: msg, data: { redirect: "/admin/products?status=DRAFT" } };
  });
}
