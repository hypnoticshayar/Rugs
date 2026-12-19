import { Check, Circle, Truck } from "lucide-react";
import { db } from "@/lib/db";
import { formatAmount, toCents } from "@/lib/money";
import { ORDER_PROGRESS, ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/constants";
import { countryName } from "@/lib/countries";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import { RugImage } from "@/components/store/rug-image";

export async function loadOrderForCustomer(id: string) {
  return db.order.findUnique({
    where: { id },
    include: {
      items: true,
      addresses: true,
      statusHistory: { where: { customerVisible: true }, orderBy: { createdAt: "asc" } },
      shipments: { orderBy: { createdAt: "desc" } },
      notes: { where: { customerVisible: true }, orderBy: { createdAt: "desc" } },
    },
  });
}

type CustomerOrder = NonNullable<Awaited<ReturnType<typeof loadOrderForCustomer>>>;

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = ["DELIVERED", "PAYMENT_CONFIRMED", "PAID"].includes(status)
    ? "bg-success/15 text-success"
    : ["CANCELLED", "FAILED", "REFUNDED", "RETURNED"].includes(status)
      ? "bg-destructive/10 text-destructive"
      : ["ON_HOLD", "PENDING_PAYMENT", "PENDING", "RETURN_REQUESTED"].includes(status)
        ? "bg-brand-soft/30 text-brand"
        : "bg-secondary text-foreground";
  return <span className={cn("inline-flex px-2 py-0.5 text-[11px] font-medium tracking-wide uppercase", tone, className)}>{ORDER_STATUS_LABELS[status] ?? PAYMENT_STATUS_LABELS[status] ?? status}</span>;
}

export function OrderTimeline({ order }: { order: CustomerOrder }) {
  const reached = new Map(order.statusHistory.map((h) => [h.status, h.createdAt]));
  if (order.paymentStatus === "PAID" || order.paymentStatus === "PARTIALLY_REFUNDED") reached.set("ORDER_PLACED", order.placedAt ?? order.paidAt ?? order.createdAt);
  const exceptional = ["ON_HOLD", "CANCELLED", "RETURN_REQUESTED", "RETURNED", "REFUNDED"].includes(order.status);
  const currentIndex = ORDER_PROGRESS.indexOf(order.status as (typeof ORDER_PROGRESS)[number]);
  // Only show production steps the order actually went through (or later standard steps).
  const steps = ORDER_PROGRESS.filter((s) => reached.has(s) || ["ORDER_PLACED", "PAYMENT_CONFIRMED", "SHIPPED", "DELIVERED"].includes(s) || ORDER_PROGRESS.indexOf(s) > currentIndex);
  return (
    <div>
      {exceptional && (
        <p className="mb-6 border border-brand-soft bg-brand-soft/10 p-4 text-sm">
          This order is currently <strong>{ORDER_STATUS_LABELS[order.status]}</strong>.
        </p>
      )}
      <ol className="relative space-y-6 border-l border-border pl-8">
        {steps.map((s) => {
          const at = reached.get(s);
          const done = Boolean(at) || (currentIndex >= 0 && ORDER_PROGRESS.indexOf(s) <= currentIndex);
          return (
            <li key={s} className="relative">
              <span className={cn("absolute top-0.5 -left-[41px] flex size-5 items-center justify-center rounded-full border", done ? "border-foreground bg-foreground text-background" : "border-border bg-background")}>
                {done ? <Check className="size-3" /> : <Circle className="size-2 fill-border stroke-none" />}
              </span>
              <p className={cn("text-sm", !done && "text-muted-foreground")}>{ORDER_STATUS_LABELS[s]}</p>
              {at && <p className="text-xs text-muted-foreground">{formatDateTime(at)}</p>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function OrderDetail({ order }: { order: CustomerOrder }) {
  const m = (v: { toString(): string }) => formatAmount(v, order.currency);
  const ship = order.addresses.find((a) => a.type === "SHIPPING");
  const bill = order.addresses.find((a) => a.type === "BILLING");
  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_360px]">
      <div className="space-y-10">
        <div className="flex flex-wrap gap-3">
          <StatusBadge status={order.status} />
          <StatusBadge status={order.paymentStatus} />
        </div>

        {order.shipments.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-2xl">Shipment</h2>
            {order.shipments.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-4 border border-border bg-card p-4 text-sm">
                <Truck className="size-5 text-brand" />
                <div className="flex-1">
                  <p className="font-medium">{s.carrier}</p>
                  {s.trackingNumber && <p className="text-muted-foreground">Tracking number: <span className="font-mono text-foreground">{s.trackingNumber}</span></p>}
                  {s.estimatedDelivery && <p className="text-muted-foreground">Estimated delivery: {formatDate(s.estimatedDelivery)}</p>}
                </div>
                {s.trackingUrl && <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" className="border border-foreground px-4 py-2 text-xs tracking-[0.15em] uppercase">Track shipment</a>}
              </div>
            ))}
          </section>
        )}

        <section>
          <h2 className="mb-4 font-display text-2xl">Items</h2>
          <ul className="divide-y divide-border border-y border-border">
            {order.items.map((i) => (
              <li key={i.id} className="flex gap-4 py-4">
                <div className="relative h-24 w-20 shrink-0 bg-muted"><RugImage src={i.imageUrl} alt={i.productName} fill sizes="80px" /></div>
                <div className="flex-1 text-sm">
                  <p className="font-display text-lg leading-tight">{i.productName}</p>
                  <p className="text-muted-foreground">{i.variantName} · Qty {i.quantity}</p>
                  {i.sku && <p className="text-xs text-muted-foreground">SKU {i.sku}</p>}
                  {i.madeToOrder && <p className="text-xs text-muted-foreground">Made to order</p>}
                </div>
                <div className="text-right text-sm">
                  <p>{m(i.lineTotal)}</p>
                  {toCents(i.discountAmount) > 0 && <p className="text-xs text-brand">−{m(i.discountAmount)}</p>}
                </div>
              </li>
            ))}
          </ul>
          <dl className="mt-4 ml-auto max-w-xs space-y-2 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{m(order.subtotal)}</dd></div>
            {toCents(order.discountTotal) > 0 && <div className="flex justify-between text-brand"><dt>Discount{order.couponCode ? ` (${order.couponCode})` : ""}</dt><dd>−{m(order.discountTotal)}</dd></div>}
            <div className="flex justify-between"><dt>Shipping{order.shippingMethodName ? ` · ${order.shippingMethodName}` : ""}</dt><dd>{toCents(order.shippingTotal) === 0 ? "Free" : m(order.shippingTotal)}</dd></div>
            {toCents(order.taxTotal) > 0 && <div className="flex justify-between"><dt>Tax{order.taxInclusive ? " (included)" : ""}</dt><dd>{m(order.taxTotal)}</dd></div>}
            <div className="flex justify-between border-t border-border pt-2 font-medium"><dt>Total</dt><dd>{m(order.total)} {order.currency}</dd></div>
            {toCents(order.refundedTotal) > 0 && <div className="flex justify-between text-destructive"><dt>Refunded</dt><dd>−{m(order.refundedTotal)}</dd></div>}
          </dl>
          {order.dutiesNote && <p className="mt-4 text-xs text-muted-foreground">{order.dutiesNote}</p>}
        </section>

        {order.notes.length > 0 && (
          <section>
            <h2 className="mb-4 font-display text-2xl">Messages from us</h2>
            {order.notes.map((n) => (
              <div key={n.id} className="mb-3 border-l-2 border-brand-soft pl-4 text-sm"><p>{n.body}</p><p className="text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p></div>
            ))}
          </section>
        )}

        <section className="grid gap-6 text-sm sm:grid-cols-2">
          {[["Shipping address", ship], ["Billing address", bill]].map(([title, a]) =>
            a && typeof a !== "string" ? (
              <div key={title as string}>
                <p className="eyebrow mb-2">{title as string}</p>
                <address className="not-italic leading-6 text-foreground/80">
                  {a.fullName}<br />{a.company && <>{a.company}<br /></>}{a.line1}<br />{a.line2 && <>{a.line2}<br /></>}{a.city}{a.state ? `, ${a.state}` : ""} {a.postalCode}<br />{countryName(a.country)}{a.phone && <><br />{a.phone}</>}
                </address>
              </div>
            ) : null,
          )}
        </section>
      </div>
      <aside className="h-fit space-y-6 border border-border bg-card p-6">
        <div>
          <p className="eyebrow mb-1">Order date</p>
          <p className="text-sm">{formatDateTime(order.createdAt)}</p>
        </div>
        {(order.estimatedDeliveryMin || order.estimatedDeliveryMax) && !["DELIVERED", "CANCELLED", "REFUNDED"].includes(order.status) && (
          <div>
            <p className="eyebrow mb-1">Estimated delivery</p>
            <p className="text-sm">{order.estimatedDeliveryMin ? `${formatDate(order.estimatedDeliveryMin)} – ` : ""}{formatDate(order.estimatedDeliveryMax)}</p>
          </div>
        )}
        <div>
          <p className="eyebrow mb-4">Progress</p>
          <OrderTimeline order={order} />
        </div>
      </aside>
    </div>
  );
}
