"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { f, splitList } from "@/lib/admin-form";
import { logAdmin } from "@/lib/audit";
import { normalizeCode } from "@/lib/pricing/coupons";
import { refreshProductAggregates } from "@/lib/catalog";
import { slugify } from "@/lib/utils";
import { UserFacingError } from "@/lib/action";
import { guarded, parseForm } from "./_guard";

function checkWindow(startsAt: Date | null, endsAt: Date | null) {
  if (startsAt && endsAt && endsAt <= startsAt) throw new UserFacingError("The end date must be after the start date.");
}

// ── Campaigns ────────────────────────────────────────────────────────────

const campaignSchema = z.object({
  id: f.optStr(64),
  name: f.str(120).pipe(z.string().min(1, "Name is required")),
  slug: f.slug(),
  headline: f.optStr(200),
  description: f.optStr(2000),
  bannerImageUrl: f.optImage(),
  promoMessage: f.optStr(200),
  startsAt: f.optDate(),
  endsAt: f.optDate(),
  status: z.enum(["DRAFT", "SCHEDULED", "ACTIVE", "ENDED"]),
  showCountdown: f.bool(),
  showOnHomepage: f.bool(),
});

export async function saveCampaign(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(campaignSchema, fd);
    if (!p.ok) return p.result;
    const { id, ...d } = p.data;
    const startsAt = d.startsAt ?? new Date();
    checkWindow(startsAt, d.endsAt);
    // Countdowns are only shown for genuine end times.
    const data = { ...d, startsAt, slug: d.slug ?? slugify(d.name), showCountdown: d.showCountdown && Boolean(d.endsAt) };
    const saved = id ? await db.saleCampaign.update({ where: { id }, data }) : await db.saleCampaign.create({ data });
    await refreshDiscountedProducts({ campaignId: saved.id });
    await logAdmin(user.id, id ? "campaign.update" : "campaign.create", "SaleCampaign", saved.id, { name: d.name, status: d.status });
    return { ok: true, message: "Campaign saved", data: id ? undefined : { redirect: "/admin/campaigns" } };
  });
}

export async function deleteCampaign(id: string) {
  return guarded(async (user) => {
    await db.$transaction([
      db.discount.updateMany({ where: { campaignId: id }, data: { campaignId: null, active: false } }),
      db.saleCampaign.delete({ where: { id } }),
    ]);
    await logAdmin(user.id, "campaign.delete", "SaleCampaign", id);
    return { ok: true, message: "Campaign deleted; its discounts were deactivated" };
  });
}

/** Product cards show a sale badge from denormalised fields; refresh them when discounts change. */
async function refreshDiscountedProducts(where: { campaignId?: string; discountId?: string }) {
  // maxDiscountPercent only tracks compare-at sales, but keep aggregates consistent for affected products.
  const discounts = await db.discount.findMany({
    where: where.discountId ? { id: where.discountId } : { campaignId: where.campaignId },
    select: { products: { select: { productId: true } } },
  });
  const ids = [...new Set(discounts.flatMap((d) => d.products.map((p) => p.productId)))];
  for (const id of ids.slice(0, 200)) await refreshProductAggregates(id);
}

// ── Automatic discounts ──────────────────────────────────────────────────

const discountSchema = z.object({
  id: f.optStr(64),
  name: f.str(120).pipe(z.string().min(1, "Name is required")),
  description: f.optStr(500),
  valueType: z.enum(["PERCENTAGE", "FIXED", "BUY_X_GET_Y"]),
  value: f.money(),
  scope: z.enum(["STOREWIDE", "PRODUCTS", "CATEGORIES"]),
  products: f.list(),
  categories: f.list(),
  buyQuantity: f.optInt(1, 100),
  getQuantity: f.optInt(1, 100),
  minSubtotal: f.optMoney(),
  maxDiscount: f.optMoney(),
  customerEligibility: z.enum(["ALL", "REGISTERED", "FIRST_ORDER"]),
  usageLimit: f.optInt(1, 1_000_000),
  priority: f.int(0, 1000).default(0),
  startsAt: f.optDate(),
  endsAt: f.optDate(),
  active: f.bool(),
  campaignId: f.optStr(64),
});

export async function saveDiscount(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(discountSchema, fd);
    if (!p.ok) return p.result;
    const { id, products, categories, ...d } = p.data;
    checkWindow(d.startsAt, d.endsAt);
    const v = Number(d.value);
    if ((d.valueType === "PERCENTAGE" || d.valueType === "BUY_X_GET_Y") && (v <= 0 || v > 100)) throw new UserFacingError("Percentages must be between 0 and 100.");
    if (d.valueType === "FIXED" && v <= 0) throw new UserFacingError("Enter a discount amount.");
    if (d.valueType === "BUY_X_GET_Y" && (!d.buyQuantity || !d.getQuantity)) throw new UserFacingError("Buy X get Y needs both quantities.");
    if (d.scope === "PRODUCTS" && products.length === 0) throw new UserFacingError("Choose at least one product.");
    if (d.scope === "CATEGORIES" && categories.length === 0) throw new UserFacingError("Choose at least one category.");
    const saved = await db.$transaction(async (tx) => {
      const row = id ? await tx.discount.update({ where: { id }, data: d }) : await tx.discount.create({ data: d });
      await tx.discountProduct.deleteMany({ where: { discountId: row.id } });
      await tx.discountCategory.deleteMany({ where: { discountId: row.id } });
      if (d.scope === "PRODUCTS") await tx.discountProduct.createMany({ data: products.map((productId) => ({ discountId: row.id, productId })), skipDuplicates: true });
      if (d.scope === "CATEGORIES") await tx.discountCategory.createMany({ data: categories.map((categoryId) => ({ discountId: row.id, categoryId })), skipDuplicates: true });
      return row;
    });
    await logAdmin(user.id, id ? "discount.update" : "discount.create", "Discount", saved.id, { name: d.name, valueType: d.valueType, value: d.value });
    return { ok: true, message: "Discount saved", data: id ? undefined : { redirect: "/admin/discounts" } };
  });
}

export async function toggleDiscount(id: string, active: boolean) {
  return guarded(async (user) => {
    await db.discount.update({ where: { id }, data: { active } });
    await logAdmin(user.id, active ? "discount.enable" : "discount.disable", "Discount", id);
    return { ok: true, message: active ? "Discount enabled" : "Discount disabled" };
  });
}

export async function deleteDiscount(id: string) {
  return guarded(async (user) => {
    await db.discount.update({ where: { id }, data: { deletedAt: new Date(), active: false } });
    await logAdmin(user.id, "discount.delete", "Discount", id);
    return { ok: true, message: "Discount deleted" };
  });
}

// ── Coupons ──────────────────────────────────────────────────────────────

const couponSchema = z.object({
  id: f.optStr(64),
  code: f.str(40).pipe(z.string().min(3, "Code must be at least 3 characters").regex(/^[A-Za-z0-9_-]+$/, "Letters, numbers, dashes and underscores only")),
  description: f.optStr(500),
  type: z.enum(["PERCENTAGE", "FIXED", "FREE_SHIPPING"]),
  value: f.optMoney(),
  scope: z.enum(["STOREWIDE", "PRODUCTS", "CATEGORIES"]),
  products: f.list(),
  categories: f.list(),
  minSubtotal: f.optMoney(),
  maxDiscount: f.optMoney(),
  firstOrderOnly: f.bool(),
  restrictedToCustomers: f.bool(),
  customerEmails: f.text(10_000),
  combinesWithDiscounts: f.bool(),
  usageLimit: f.optInt(1, 1_000_000),
  perCustomerLimit: f.optInt(1, 1000),
  startsAt: f.optDate(),
  endsAt: f.optDate(),
  active: f.bool(),
});

export async function saveCoupon(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(couponSchema, fd);
    if (!p.ok) return p.result;
    const { id, products, categories, customerEmails, ...d } = p.data;
    checkWindow(d.startsAt, d.endsAt);
    const value = d.type === "FREE_SHIPPING" ? "0" : d.value;
    if (d.type !== "FREE_SHIPPING" && (!value || Number(value) <= 0)) throw new UserFacingError("Enter the coupon value.");
    if (d.type === "PERCENTAGE" && Number(value) > 100) throw new UserFacingError("Percentages must be at most 100.");
    if (d.scope === "PRODUCTS" && products.length === 0) throw new UserFacingError("Choose at least one product.");
    if (d.scope === "CATEGORIES" && categories.length === 0) throw new UserFacingError("Choose at least one category.");
    const emails = splitList(customerEmails).map((e) => e.toLowerCase());
    const customers = emails.length ? await db.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true } }) : [];
    if (d.restrictedToCustomers && customers.length === 0) throw new UserFacingError("Add at least one registered customer email for a restricted coupon.");
    const missing = emails.filter((e) => !customers.some((c) => c.email === e));
    const data = { ...d, code: normalizeCode(d.code), value: value ?? "0" };
    const saved = await db.$transaction(async (tx) => {
      const row = id ? await tx.coupon.update({ where: { id }, data }) : await tx.coupon.create({ data });
      await tx.couponProduct.deleteMany({ where: { couponId: row.id } });
      await tx.couponCategory.deleteMany({ where: { couponId: row.id } });
      await tx.couponCustomer.deleteMany({ where: { couponId: row.id } });
      if (d.scope === "PRODUCTS") await tx.couponProduct.createMany({ data: products.map((productId) => ({ couponId: row.id, productId })), skipDuplicates: true });
      if (d.scope === "CATEGORIES") await tx.couponCategory.createMany({ data: categories.map((categoryId) => ({ couponId: row.id, categoryId })), skipDuplicates: true });
      if (customers.length) await tx.couponCustomer.createMany({ data: customers.map((c) => ({ couponId: row.id, userId: c.id })), skipDuplicates: true });
      return row;
    });
    await logAdmin(user.id, id ? "coupon.update" : "coupon.create", "Coupon", saved.id, { code: data.code });
    return {
      ok: true,
      message: missing.length ? `Coupon saved. No account found for: ${missing.join(", ")}` : "Coupon saved",
      data: id ? undefined : { redirect: "/admin/coupons" },
    };
  });
}

export async function toggleCoupon(id: string, active: boolean) {
  return guarded(async (user) => {
    await db.coupon.update({ where: { id }, data: { active } });
    await logAdmin(user.id, active ? "coupon.enable" : "coupon.disable", "Coupon", id);
    return { ok: true, message: active ? "Coupon enabled" : "Coupon disabled" };
  });
}

export async function deleteCoupon(id: string) {
  return guarded(async (user) => {
    // Keep the row (usage history references it) but free the code for reuse.
    await db.coupon.update({ where: { id }, data: { deletedAt: new Date(), active: false, code: `DELETED-${id}` } });
    await logAdmin(user.id, "coupon.delete", "Coupon", id);
    return { ok: true, message: "Coupon deleted" };
  });
}
