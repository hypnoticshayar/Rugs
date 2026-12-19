import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { formatAmount } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { StatusBadge } from "@/components/store/order-detail";
import { RugImage } from "@/components/store/rug-image";

export const metadata: Metadata = { title: "My account", robots: { index: false } };

const PENDING = ["PAYMENT_CONFIRMED", "PROCESSING", "IN_PRODUCTION", "QUALITY_INSPECTION", "READY_FOR_DISPATCH", "SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "ON_HOLD"] as const;

export default async function AccountPage() {
  const user = await requireUser();
  const paidWhere = { userId: user.id, status: { not: "PENDING_PAYMENT" as const } };
  const [total, pending, delivered, recent, wishlist] = await Promise.all([
    db.order.count({ where: paidWhere }),
    db.order.count({ where: { userId: user.id, status: { in: [...PENDING] } } }),
    db.order.count({ where: { userId: user.id, status: "DELIVERED" } }),
    db.order.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 5, include: { items: { take: 1 } } }),
    db.wishlistItem.findMany({ where: { wishlist: { userId: user.id } }, take: 4, include: { product: { include: { images: { take: 1, orderBy: { sortOrder: "asc" } } } } } }),
  ]);
  return (
    <div className="space-y-12">
      <div>
        <h1 className="text-4xl">Welcome, {user.name.split(" ")[0]}</h1>
        {!user.emailVerified && <p className="mt-2 text-sm text-destructive">Please verify your email address.</p>}
      </div>
      <dl className="grid grid-cols-3 gap-4">
        {[["Total orders", total], ["In progress", pending], ["Delivered", delivered]].map(([l, v]) => (
          <div key={l} className="border border-border bg-card p-5">
            <dt className="eyebrow">{l}</dt>
            <dd className="mt-2 font-display text-4xl">{v}</dd>
          </div>
        ))}
      </dl>
      <section>
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="font-display text-2xl">Recent orders</h2>
          <Link href="/account/orders" className="text-xs underline underline-offset-4">View all</Link>
        </div>
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">No orders yet. <Link href="/shop" className="underline">Start shopping</Link>.</p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {recent.map((o) => (
              <li key={o.id}>
                <Link href={`/account/orders/${o.number}`} className="flex items-center gap-4 py-4 hover:bg-muted/50">
                  <div className="relative h-16 w-12 shrink-0 bg-muted"><RugImage src={o.items[0]?.imageUrl} alt="" fill sizes="48px" /></div>
                  <div className="flex-1 text-sm">
                    <p className="font-medium">{o.number}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(o.createdAt)} · {o.items[0]?.productName}</p>
                  </div>
                  <StatusBadge status={o.status} />
                  <p className="w-28 text-right text-sm">{formatAmount(o.total, o.currency)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="grid gap-8 md:grid-cols-2">
        <div>
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-display text-2xl">Wishlist</h2>
            <Link href="/wishlist" className="text-xs underline underline-offset-4">View all</Link>
          </div>
          {wishlist.length === 0 ? <p className="text-sm text-muted-foreground">Nothing saved yet.</p> : (
            <div className="grid grid-cols-4 gap-2">
              {wishlist.map((w) => (
                <Link key={w.id} href={`/products/${w.product.slug}`} className="relative aspect-[4/5] bg-muted"><RugImage src={w.product.images[0]?.url} alt={w.product.title} fill sizes="100px" /></Link>
              ))}
            </div>
          )}
        </div>
        <div>
          <h2 className="mb-4 font-display text-2xl">Account details</h2>
          <dl className="space-y-1 text-sm">
            <div><dt className="inline text-muted-foreground">Name: </dt><dd className="inline">{user.name}</dd></div>
            <div><dt className="inline text-muted-foreground">Email: </dt><dd className="inline">{user.email}</dd></div>
            <div><dt className="inline text-muted-foreground">Phone: </dt><dd className="inline">{user.phone ?? "—"}</dd></div>
          </dl>
          <Link href="/account/profile" className="mt-3 inline-block text-xs underline underline-offset-4">Edit details</Link>
        </div>
      </section>
    </div>
  );
}
