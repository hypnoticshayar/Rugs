import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { formatAmount, toCents } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { StatusBadge } from "@/components/store/order-detail";
import { RugImage } from "@/components/store/rug-image";

export const metadata: Metadata = { title: "My orders", robots: { index: false } };

export default async function OrdersPage() {
  const user = await requireUser("/account/orders");
  const orders = await db.order.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { items: true, shipments: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  return (
    <div>
      <h1 className="mb-8 text-4xl">Orders</h1>
      {orders.length === 0 && <p className="text-sm text-muted-foreground">You haven&apos;t placed any orders yet.</p>}
      <div className="space-y-6">
        {orders.map((o) => (
          <article key={o.id} className="border border-border bg-card">
            <header className="flex flex-wrap items-center gap-x-8 gap-y-2 border-b border-border p-5 text-sm">
              <div><p className="eyebrow">Order</p><p>{o.number}</p></div>
              <div><p className="eyebrow">Placed</p><p>{formatDate(o.createdAt)}</p></div>
              <div><p className="eyebrow">Total</p><p>{formatAmount(o.total, o.currency)}</p></div>
              <div className="flex gap-2"><StatusBadge status={o.status} /><StatusBadge status={o.paymentStatus} /></div>
              <Link href={`/account/orders/${o.number}`} className="ml-auto border border-foreground px-4 py-2 text-xs tracking-[0.15em] uppercase">View order</Link>
            </header>
            <ul className="divide-y divide-border">
              {o.items.map((i) => (
                <li key={i.id} className="flex items-center gap-4 p-5 text-sm">
                  <div className="relative h-20 w-16 shrink-0 bg-muted"><RugImage src={i.imageUrl} alt={i.productName} fill sizes="64px" /></div>
                  <div className="flex-1">
                    <p className="font-display text-lg">{i.productName}</p>
                    <p className="text-muted-foreground">{i.variantName} · Qty {i.quantity} · {formatAmount(i.unitPrice, o.currency)} each</p>
                  </div>
                  <p>{formatAmount(i.lineTotal, o.currency)}</p>
                </li>
              ))}
            </ul>
            <footer className="flex flex-wrap gap-x-6 gap-y-1 border-t border-border px-5 py-3 text-xs text-muted-foreground">
              <span>Shipping: {toCents(o.shippingTotal) === 0 ? "Free" : formatAmount(o.shippingTotal, o.currency)}</span>
              {toCents(o.discountTotal) > 0 && <span>Discount: −{formatAmount(o.discountTotal, o.currency)}</span>}
              {toCents(o.taxTotal) > 0 && <span>Tax: {formatAmount(o.taxTotal, o.currency)}</span>}
              {o.shipments[0]?.trackingNumber && <span>{o.shipments[0].carrier}: {o.shipments[0].trackingNumber}</span>}
              {o.estimatedDeliveryMax && !["DELIVERED", "CANCELLED"].includes(o.status) && <span>Est. delivery by {formatDate(o.estimatedDeliveryMax)}</span>}
            </footer>
          </article>
        ))}
      </div>
    </div>
  );
}
