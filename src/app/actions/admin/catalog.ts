"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { f } from "@/lib/admin-form";
import { logAdmin } from "@/lib/audit";
import { refreshProductAggregates } from "@/lib/catalog";
import { setStock } from "@/lib/inventory";
import { slugify } from "@/lib/utils";
import { UserFacingError } from "@/lib/action";
import { guarded, idSchema, parseForm } from "./_guard";

const categorySchema = z.object({
  id: f.optStr(64),
  name: f.str(120).pipe(z.string().min(1, "Name is required")),
  slug: f.slug(),
  description: f.optStr(2000),
  imageUrl: f.optImage(),
  parentId: f.optStr(64),
  sortOrder: f.int(0, 10000).default(0),
  published: f.bool(),
  featured: f.bool(),
  seoTitle: f.optStr(160),
  seoDescription: f.optStr(320),
});

export async function saveCategory(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(categorySchema, fd);
    if (!p.ok) return p.result;
    const { id, ...d } = p.data;
    if (id && d.parentId === id) throw new UserFacingError("A category cannot be its own parent.");
    if (id && d.parentId) {
      // Prevent cycles: the new parent must not be a descendant of this category.
      let cursor: string | null = d.parentId;
      for (let i = 0; cursor && i < 20; i++) {
        if (cursor === id) throw new UserFacingError("That parent is inside this category.");
        cursor = (await db.category.findUnique({ where: { id: cursor }, select: { parentId: true } }))?.parentId ?? null;
      }
    }
    const data = { ...d, slug: d.slug ?? slugify(d.name) };
    const saved = id ? await db.category.update({ where: { id }, data }) : await db.category.create({ data });
    await logAdmin(user.id, id ? "category.update" : "category.create", "Category", saved.id, { name: d.name });
    return { ok: true, message: id ? "Category saved" : "Category created" };
  });
}

export async function deleteCategory(id: string) {
  return guarded(async (user) => {
    await db.$transaction([
      db.category.updateMany({ where: { parentId: id }, data: { parentId: null } }),
      db.productCategory.deleteMany({ where: { categoryId: id } }),
      db.category.update({ where: { id }, data: { deletedAt: new Date(), published: false, slug: `deleted-${id}` } }),
    ]);
    await logAdmin(user.id, "category.delete", "Category", id);
    return { ok: true, message: "Category deleted" };
  });
}

export async function moveCategory(id: string, direction: -1 | 1) {
  return guarded(async () => {
    const cat = await db.category.findUniqueOrThrow({ where: { id } });
    const siblings = await db.category.findMany({ where: { parentId: cat.parentId, deletedAt: null }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
    const i = siblings.findIndex((s) => s.id === id);
    const j = i + direction;
    if (j < 0 || j >= siblings.length) return { ok: true };
    [siblings[i], siblings[j]] = [siblings[j], siblings[i]];
    await db.$transaction(siblings.map((s, idx) => db.category.update({ where: { id: s.id }, data: { sortOrder: idx } })));
    return { ok: true, message: "Reordered" };
  });
}

const stockSchema = z.object({
  inventoryId: idSchema,
  quantity: f.int(0, 100000),
  lowStockThreshold: f.int(0, 10000),
  note: f.optStr(200),
});

export async function adjustStock(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(stockSchema, fd);
    if (!p.ok) return p.result;
    const inv = await db.$transaction(async (tx) => {
      await tx.inventory.update({ where: { id: p.data.inventoryId }, data: { lowStockThreshold: p.data.lowStockThreshold } });
      await setStock(tx, p.data.inventoryId, p.data.quantity, user.id, p.data.note ?? "Inventory screen");
      return tx.inventory.findUniqueOrThrow({ where: { id: p.data.inventoryId }, include: { variant: { select: { productId: true, sku: true } } } });
    });
    await refreshProductAggregates(inv.variant.productId);
    await logAdmin(user.id, "inventory.adjust", "Inventory", inv.id, { sku: inv.variant.sku, quantity: p.data.quantity });
    return { ok: true, message: `Stock for ${inv.variant.sku} set to ${p.data.quantity}` };
  });
}
