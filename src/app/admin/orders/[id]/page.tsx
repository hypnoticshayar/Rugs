import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatAmount, formatMoney, fromCents, toCents } from "@/lib/money";
import { CARRIERS, ORDER_STATUS_LABELS } from "@/lib/constants";
import { MANUAL_STATUSES, checkTransition, isPaid } from "@/lib/order-status";
import { countryName } from "@/lib/countries";
import { formatDate, formatDateTime } from "@/lib/utils";
import { getCurrentUser } from "@/lib/session";
import { addOrderNote, changeOrderStatus, issueRefund, saveShipment } from "@/app/actions/admin/orders";
import { ActionForm } from "@/components/admin/action-form";
import { Field, PageHeader, Panel, Pill, inputCls, textareaCls } from "@/components/admin/ui";
import { OrderStatusPill, PaymentStatusPill } from "@/components/admin/status";

export const metadata: Metadata = { title: "Order" };

export default async function OrderDetailPage(props: PageProps<"/admin/orders/[id]">) {
  const { id } = await props.params;
  const [order, me] = await Promise.all([
    db.order.findUnique({
      where: { id },
      include: {
        items: true,
        addresses: true,
        payments: { orderBy: { createdAt: "desc" } },
        refunds: { orderBy: { createdAt: "desc" } },
        shipments: { orderBy: { createdAt: "desc" } },
        statusHistory: { orderBy: { createdAt: "desc" } },
        notes: { orderBy: { createdAt: "desc" } },
        user: { select: { id: true, name: true } },
        customQuote: { select: { number: true, inquiryId: true } },
      },
    }),
    getCurrentUser(),
  ]);
  if (!order) notFound();
  const actorIds = [...new Set([...order.statusHistory.map((h) => h.actorId), ...order.notes.map((n) => n.authorId)].filter(Boolean) as string[])];
  const actors = new Map((await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const ship = order.addresses.find((a) => a.type === "SHIPPING");
  const bill = order.addresses.find((a) => a.type === "BILLING");
  const money = (v: { toString(): string }) => formatAmount(v, order.currency);
  const refundable = toCents(order.total) - toCents(order.refundedTotal);
  const allowedStatuses = MANUAL_STATUSES.filter((s) => !checkTransition(order.status, s, order.paymentStatus));
  const paid = isPaid(order.paymentStatus);
  const shipment = order.shipments[0];

  return (
    <div className="space-y-6">
      <Link href="/admin/orders" className="text-sm text-muted-foreground hover:underline">← Orders</Link>
      <PageHeader
        title={`Order ${order.number}`}
        description={`Created ${formatDateTime(order.createdAt)}${order.paidAt ? ` · Paid ${formatDateTime(order.paidAt)}` : ""}`}
        actions={<div className="flex items-center gap-2"><OrderStatusPill status={order.status} /><PaymentStatusPill status={order.paymentStatus} /></div>}
      />
      {order.status === "PENDING_PAYMENT" && (
        <p className="rounded-md border border-brand-soft/50 bg-brand-soft/10 p-3 text-sm">
          Payment has not been confirmed by the payment provider. Stock is {order.inventoryState === "RESERVED" ? `reserved until ${formatDateTime(order.reservationExpiresAt)}` : "not reserved"}. Do not fulfil this order.
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title="Items">
            <ul className="divide-y divide-border">
              {order.items.map((i) => (
                <li key={i.id} className="flex gap-4 py-3 first:pt-0">
                  {i.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={i.imageUrl} alt="" className="size-16 rounded object-cover" />
                  )}
                  <div className="flex-1 text-sm">
                    <p className="font-medium">{i.productId ? <Link href={`/admin/products/${i.productId}`} className="hover:underline">{i.productName}</Link> : i.productName}</p>
                    <p className="text-xs text-muted-foreground">{[i.variantName, i.sku && `SKU ${i.sku}`, i.madeToOrder && `Made to order · ${i.productionDays ?? "?"} production days`].filter(Boolean).join(" · ")}</p>
                    {toCents(i.discountAmount) > 0 && <p className="text-xs text-success">Discount −{money(i.discountAmount)}</p>}
                  </div>
                  <div className="text-right text-sm tabular-nums">
                    <p>{i.quantity} × {money(i.unitPrice)}</p>
                    <p className="font-medium">{money(i.lineTotal)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-1.5 border-t border-border pt-4 text-sm">
              {[
                ["Subtotal", money(order.subtotal)],
                ...(toCents(order.discountTotal) ? [[`Discounts${order.couponCode ? ` (coupon ${order.couponCode})` : ""}`, `−${money(order.discountTotal)}`]] : []),
                [`Shipping — ${order.shippingMethodName ?? "—"}`, money(order.shippingTotal)],
                [order.taxInclusive ? "Tax (included)" : "Tax", money(order.taxTotal)],
              ].map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted-foreground">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}
              <div className="flex justify-between pt-1 font-medium"><dt>Total charged</dt><dd className="tabular-nums">{money(order.total)}</dd></div>
              {toCents(order.refundedTotal) > 0 && <div className="flex justify-between text-destructive"><dt>Refunded</dt><dd className="tabular-nums">−{money(order.refundedTotal)}</dd></div>}
              {order.currency !== order.baseCurrency && (
                <p className="pt-1 text-xs text-muted-foreground">Charged in {order.currency} at 1 {order.baseCurrency} = {Number(order.exchangeRate).toFixed(4)} {order.currency} · Base total {formatAmount(order.totalBase, order.baseCurrency)}</p>
              )}
              {Array.isArray(order.appliedDiscounts) && order.appliedDiscounts.length > 0 && (
                <p className="text-xs text-muted-foreground">Automatic discounts: {(order.appliedDiscounts as { name: string }[]).map((d) => d.name).join(", ")}</p>
              )}
            </dl>
          </Panel>

          <div className="grid gap-6 md:grid-cols-2">
            <Panel title="Update status">
              {allowedStatuses.length === 0 ? (
                <p className="text-sm text-muted-foreground">This order is closed; no further status changes are possible.</p>
              ) : (
                <ActionForm action={changeOrderStatus} submitLabel="Update status">
                  <input type="hidden" name="orderId" value={order.id} />
                  <Field label="New status">
                    <select name="status" className={inputCls} required>
                      {allowedStatuses.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>)}
                    </select>
                  </Field>
                  <Field label="Note (optional)"><textarea name="note" rows={2} className={textareaCls} maxLength={1000} /></Field>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="customerVisible" defaultChecked /> Show note to customer</label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notifyCustomer" defaultChecked /> Email the customer</label>
                  {order.inventoryState === "COMMITTED" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="restock" /> Return items to stock (when cancelling or returned)</label>}
                </ActionForm>
              )}
            </Panel>

            <Panel title={shipment ? "Shipment & tracking" : "Add shipment"}>
              {!paid ? (
                <p className="text-sm text-muted-foreground">Shipments can be added once payment is confirmed.</p>
              ) : (
                <ActionForm action={saveShipment} submitLabel={shipment ? "Update shipment" : "Save shipment"}>
                  <input type="hidden" name="orderId" value={order.id} />
                  {shipment && <input type="hidden" name="shipmentId" value={shipment.id} />}
                  <Field label="Carrier">
                    <select name="carrier" className={inputCls} defaultValue={CARRIERS.includes(shipment?.carrier as never) ? shipment?.carrier : shipment ? "Other" : "DHL Express"}>
                      {CARRIERS.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </Field>
                  <Field label="Carrier name (if Other)"><input name="carrierOther" className={inputCls} defaultValue={shipment && !CARRIERS.includes(shipment.carrier as never) ? shipment.carrier : ""} /></Field>
                  <Field label="Tracking number"><input name="trackingNumber" className={inputCls} defaultValue={shipment?.trackingNumber ?? ""} /></Field>
                  <Field label="Tracking URL" hint="Left blank, it is generated for known carriers."><input name="trackingUrl" type="url" className={inputCls} defaultValue={shipment?.trackingUrl ?? ""} /></Field>
                  <Field label="Estimated delivery"><input name="estimatedDelivery" type="date" className={inputCls} defaultValue={shipment?.estimatedDelivery?.toISOString().slice(0, 10) ?? ""} /></Field>
                  {!["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"].includes(order.status) && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="markShipped" defaultChecked /> Mark order as shipped</label>}
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notifyCustomer" defaultChecked /> Email tracking details to the customer</label>
                </ActionForm>
              )}
            </Panel>
          </div>

          <Panel title="Payments & refunds">
            {order.payments.length === 0 ? <p className="text-sm text-muted-foreground">No payment attempts recorded.</p> : (
              <ul className="space-y-2 text-sm">
                {order.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2">
                    <span>{p.provider} · <span className="font-mono text-xs">{p.providerPaymentId ?? p.providerOrderId}</span>{p.method && ` · ${p.method}`}</span>
                    <span className="flex items-center gap-2 tabular-nums">{formatAmount(p.amount, p.currency)} <PaymentStatusPill status={p.status} /></span>
                    {p.failureReason && <span className="w-full text-xs text-destructive">{p.failureReason}</span>}
                  </li>
                ))}
              </ul>
            )}
            {order.refunds.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {order.refunds.map((r) => (
                  <li key={r.id} className="flex justify-between"><span>Refund {formatDateTime(r.createdAt)}{r.reason && ` — ${r.reason}`}</span><span className="flex items-center gap-2 tabular-nums">{formatAmount(r.amount, r.currency)} <Pill tone={r.status === "SUCCEEDED" ? "good" : r.status === "FAILED" ? "bad" : "warn"}>{r.status}</Pill></span></li>
                ))}
              </ul>
            )}
            {paid && refundable > 0 && me?.role === "ADMIN" && (
              <details className="mt-4 rounded-md border border-border p-4">
                <summary className="cursor-pointer text-sm font-medium">Issue a refund</summary>
                <ActionForm action={issueRefund} submitLabel="Issue refund" submitVariant="destructive" className="mt-4" confirmMessage="Refund this payment through the payment provider? This cannot be undone.">
                  <input type="hidden" name="orderId" value={order.id} />
                  <Field label={`Amount (${order.currency}) — up to ${formatAmount(fromCents(refundable), order.currency)}`}><input name="amount" inputMode="decimal" className={inputCls} defaultValue={fromCents(refundable)} required /></Field>
                  <Field label="Reason"><input name="reason" className={inputCls} maxLength={500} /></Field>
                  {order.inventoryState === "COMMITTED" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="restock" /> Return items to stock</label>}
                  <Field label='Type "REFUND" to confirm'><input name="confirm" className={inputCls} autoComplete="off" required /></Field>
                </ActionForm>
              </details>
            )}
          </Panel>

          <Panel title="Timeline">
            <ol className="space-y-3 text-sm">
              {order.statusHistory.map((h) => (
                <li key={h.id} className="flex gap-3">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" />
                  <div>
                    <p><span className="font-medium">{ORDER_STATUS_LABELS[h.status]}</span> <span className="text-xs text-muted-foreground">{formatDateTime(h.createdAt)} · {h.actorId ? actors.get(h.actorId) ?? "Staff" : "System"}{!h.customerVisible && " · internal"}</span></p>
                    {h.note && <p className="text-muted-foreground">{h.note}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Customer">
            <div className="space-y-1 text-sm">
              <p>{order.user ? <Link href={`/admin/customers/${order.user.id}`} className="font-medium hover:underline">{order.user.name}</Link> : <span className="font-medium">Guest checkout</span>}</p>
              <p><a href={`mailto:${order.email}`} className="hover:underline">{order.email}</a></p>
              {order.phone && <p>{order.phone}</p>}
              {order.customerNote && <p className="mt-2 rounded bg-muted/50 p-2 text-xs">“{order.customerNote}”</p>}
              {order.customQuote && <p className="pt-2 text-xs">From custom quote <Link className="underline" href={`/admin/custom-requests/${order.customQuote.inquiryId}`}>{order.customQuote.number}</Link></p>}
            </div>
          </Panel>
          {[["Shipping address", ship], ["Billing address", bill]].map(([label, a]) =>
            a && typeof a === "object" ? (
              <Panel key={label as string} title={label as string}>
                <address className="text-sm not-italic leading-relaxed">
                  {a.fullName}<br />{a.company && <>{a.company}<br /></>}{a.line1}<br />{a.line2 && <>{a.line2}<br /></>}{[a.city, a.state, a.postalCode].filter(Boolean).join(", ")}<br />{countryName(a.country)}{a.phone && <><br />{a.phone}</>}
                </address>
              </Panel>
            ) : null,
          )}
          <Panel title="Delivery">
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Method</dt><dd>{order.shippingMethodName ?? "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Estimate</dt><dd>{order.estimatedDeliveryMin ? `${formatDate(order.estimatedDeliveryMin)} – ${formatDate(order.estimatedDeliveryMax)}` : "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Duties</dt><dd>{order.dutiesPolicy.replace(/_/g, " ").toLowerCase()}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Inventory</dt><dd>{order.inventoryState.toLowerCase()}</dd></div>
              {order.shipments.map((s) => (
                <div key={s.id} className="mt-2 rounded bg-muted/40 p-2 text-xs">
                  {s.carrier} {s.trackingNumber && <>· {s.trackingUrl ? <a href={s.trackingUrl} target="_blank" rel="noreferrer" className="underline">{s.trackingNumber}</a> : s.trackingNumber}</>}
                  {s.shippedAt && <> · shipped {formatDate(s.shippedAt)}</>}
                </div>
              ))}
            </dl>
          </Panel>
          <Panel title="Internal notes">
            <ActionForm action={addOrderNote} submitLabel="Add note" resetOnSuccess>
              <input type="hidden" name="orderId" value={order.id} />
              <textarea name="body" rows={3} className={`${textareaCls} w-full`} placeholder="Visible to staff only unless shared" required maxLength={2000} aria-label="Note" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="customerVisible" /> Share with customer on their order page</label>
            </ActionForm>
            <ul className="mt-4 space-y-3 text-sm">
              {order.notes.map((n) => (
                <li key={n.id} className="border-l-2 border-border pl-3">
                  <p className="whitespace-pre-wrap">{n.body}</p>
                  <p className="text-xs text-muted-foreground">{n.authorId ? actors.get(n.authorId) ?? "Staff" : "System"} · {formatDateTime(n.createdAt)}{n.customerVisible && " · shared"}</p>
                </li>
              ))}
            </ul>
          </Panel>
          <p className="text-xs text-muted-foreground">Base value {formatMoney(toCents(order.totalBase), order.baseCurrency)}</p>
        </div>
      </div>
    </div>
  );
}
