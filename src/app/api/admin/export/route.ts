import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser, isStaff } from "@/lib/session";
import { parseRange, salesWhere } from "@/lib/analytics";
import { logAdmin } from "@/lib/audit";
import type { Prisma } from "@/generated/prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** CSV cell escaping, including protection against spreadsheet formula injection. */
function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const toCsv = (header: string[], rows: unknown[][]) => [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!isStaff(user)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(request.url);
  const type = url.searchParams.get("type");
  const sp = Object.fromEntries(url.searchParams);
  const hasRange = Boolean(sp.from || sp.to);
  const range = parseRange({ ...sp, range: "custom" });
  let csv: string;

  switch (type) {
    case "orders": {
      const where: Prisma.OrderWhereInput = {
        ...(hasRange && { createdAt: { gte: range.from, lt: range.to } }),
        ...(sp.status && { status: sp.status as Prisma.OrderWhereInput["status"] }),
      };
      const orders = await db.order.findMany({ where, orderBy: { createdAt: "desc" }, take: 20_000, include: { addresses: { where: { type: "SHIPPING" } } } });
      csv = toCsv(
        ["number", "created_at", "paid_at", "status", "payment_status", "email", "name", "country", "currency", "subtotal", "discount", "shipping", "tax", "total", "refunded", "base_currency", "total_base", "coupon", "shipping_method"],
        orders.map((o) => [o.number, o.createdAt, o.paidAt, o.status, o.paymentStatus, o.email, o.addresses[0]?.fullName, o.shippingCountry, o.currency, o.subtotal, o.discountTotal, o.shippingTotal, o.taxTotal, o.total, o.refundedTotal, o.baseCurrency, o.totalBase, o.couponCode, o.shippingMethodName]),
      );
      break;
    }
    case "sales": {
      const items = await db.orderItem.findMany({ where: { order: salesWhere(range) }, take: 50_000, include: { order: { select: { number: true, paidAt: true, currency: true, shippingCountry: true, baseCurrency: true } } } });
      csv = toCsv(
        ["order", "paid_at", "country", "product", "variant", "sku", "quantity", "currency", "unit_price", "discount", "line_total", "base_currency", "line_total_base"],
        items.map((i) => [i.order.number, i.order.paidAt, i.order.shippingCountry, i.productName, i.variantName, i.sku, i.quantity, i.order.currency, i.unitPrice, i.discountAmount, i.lineTotal, i.order.baseCurrency, i.lineTotalBase]),
      );
      break;
    }
    case "products": {
      const products = await db.product.findMany({ where: { deletedAt: null }, include: { variants: { include: { inventory: true } } }, orderBy: { title: "asc" } });
      csv = toCsv(
        ["product", "slug", "status", "variant", "sku", "price", "compare_at", "on_hand", "reserved", "track_inventory", "sales_count"],
        products.flatMap((p) => p.variants.map((v) => [p.title, p.slug, p.status, v.name, v.sku, v.price, v.compareAtPrice, v.inventory?.quantity, v.inventory?.reserved, v.inventory?.trackInventory, p.salesCount])),
      );
      break;
    }
    case "inventory": {
      const inv = await db.inventory.findMany({ include: { variant: { include: { product: { select: { title: true, deletedAt: true } } } } } });
      csv = toCsv(
        ["product", "variant", "sku", "on_hand", "reserved", "available", "low_stock_threshold", "track_inventory", "allow_backorder"],
        inv.filter((i) => !i.variant.product.deletedAt).map((i) => [i.variant.product.title, i.variant.name, i.variant.sku, i.quantity, i.reserved, i.quantity - i.reserved, i.lowStockThreshold, i.trackInventory, i.allowBackorder]),
      );
      break;
    }
    case "customers": {
      const users = await db.user.findMany({ where: { role: "CUSTOMER" }, orderBy: { createdAt: "desc" }, select: { name: true, email: true, phone: true, emailVerified: true, disabled: true, createdAt: true, _count: { select: { orders: true } } } });
      csv = toCsv(["name", "email", "phone", "email_verified", "disabled", "joined", "orders"], users.map((u) => [u.name, u.email, u.phone, u.emailVerified, u.disabled, u.createdAt, u._count.orders]));
      break;
    }
    default:
      return NextResponse.json({ error: "Unknown export type" }, { status: 400 });
  }

  await logAdmin(user!.id, "export.csv", "Export", type, hasRange ? { from: range.from, to: range.to } : undefined);
  return new NextResponse(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="truetuftedrugs-${type}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
