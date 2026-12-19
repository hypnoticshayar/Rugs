import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/currency";
import { formatAmount, formatMoney, toCents } from "@/lib/money";
import { SALE_STATUSES } from "@/lib/analytics";
import { countryName } from "@/lib/countries";
import { formatDate, formatDateTime } from "@/lib/utils";
import { addCustomerNote, setCustomerDisabled } from "@/app/actions/admin/people";
import { ActionButton, ActionForm } from "@/components/admin/action-form";
import { PageHeader, Panel, Pill, StatCard, Table, Td, textareaCls } from "@/components/admin/ui";
import { OrderStatusPill, PaymentStatusPill } from "@/components/admin/status";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage(props: PageProps<"/admin/customers/[id]">) {
  const { id } = await props.params;
  const [u, settings] = await Promise.all([
    db.user.findUnique({
      where: { id },
      include: {
        addresses: true,
        orders: { orderBy: { createdAt: "desc" }, take: 50 },
        customerNotes: { orderBy: { createdAt: "desc" }, include: { author: { select: { name: true } } } },
        inquiries: { orderBy: { createdAt: "desc" }, select: { id: true, number: true, status: true, createdAt: true } },
        reviews: { orderBy: { createdAt: "desc" }, take: 10, select: { id: true, rating: true, status: true, product: { select: { title: true } } } },
        accounts: { select: { providerId: true } },
      },
    }),
    getStoreSettings(),
  ]);
  if (!u) notFound();
  const paid = u.orders.filter((o) => (SALE_STATUSES as readonly string[]).includes(o.paymentStatus));
  const spend = paid.reduce((s, o) => s + toCents(o.totalBase) - toCents(o.refundedTotalBase), 0);
  return (
    <div className="space-y-6">
      <Link href="/admin/customers" className="text-sm text-muted-foreground hover:underline">← Customers</Link>
      <PageHeader
        title={u.name}
        description={`${u.email}${u.phone ? ` · ${u.phone}` : ""} · joined ${formatDate(u.createdAt)} · sign-in: ${u.accounts.map((a) => (a.providerId === "credential" ? "email" : a.providerId)).join(", ") || "—"}`}
        actions={<>
          {u.role !== "CUSTOMER" && <Pill tone="info">{u.role.toLowerCase()}</Pill>}
          {u.disabled && <Pill tone="bad">Disabled</Pill>}
          <ActionButton action={setCustomerDisabled.bind(null, u.id, !u.disabled)} variant={u.disabled ? "outline" : "destructive"} confirmMessage={u.disabled ? undefined : "Disable this account? The customer will be signed out and unable to sign in."}>{u.disabled ? "Enable account" : "Disable account"}</ActionButton>
        </>}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Paid orders" value={paid.length} />
        <StatCard label="Lifetime spend (net of refunds)" value={formatMoney(spend, settings.baseCurrency)} />
        <StatCard label="Average order" value={formatMoney(paid.length ? Math.round(spend / paid.length) : 0, settings.baseCurrency)} />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title="Orders">
            <Table head={["Order", "Status", "Payment", "Total", "Date"]} empty="No orders yet.">
              {u.orders.map((o) => (
                <tr key={o.id}>
                  <Td><Link href={`/admin/orders/${o.id}`} className="hover:underline">{o.number}</Link></Td>
                  <Td><OrderStatusPill status={o.status} /></Td>
                  <Td><PaymentStatusPill status={o.paymentStatus} /></Td>
                  <Td className="tabular-nums">{formatAmount(o.total, o.currency)}</Td>
                  <Td className="text-xs text-muted-foreground">{formatDate(o.createdAt)}</Td>
                </tr>
              ))}
            </Table>
          </Panel>
          {u.inquiries.length > 0 && (
            <Panel title="Custom rug requests">
              <ul className="space-y-1 text-sm">{u.inquiries.map((i) => <li key={i.id}><Link href={`/admin/custom-requests/${i.id}`} className="hover:underline">{i.number}</Link> · {i.status.toLowerCase()} · {formatDate(i.createdAt)}</li>)}</ul>
            </Panel>
          )}
          {u.reviews.length > 0 && (
            <Panel title="Reviews">
              <ul className="space-y-1 text-sm">{u.reviews.map((r) => <li key={r.id}>{r.product.title} · {r.rating}★ · {r.status.toLowerCase()}</li>)}</ul>
            </Panel>
          )}
        </div>
        <div className="space-y-6">
          <Panel title="Addresses">
            {u.addresses.length === 0 ? <p className="text-sm text-muted-foreground">No saved addresses.</p> : (
              <ul className="space-y-3 text-sm">
                {u.addresses.map((a) => (
                  <li key={a.id}><address className="not-italic">{a.fullName}<br />{a.line1}{a.line2 && `, ${a.line2}`}<br />{[a.city, a.state, a.postalCode].filter(Boolean).join(", ")}<br />{countryName(a.country)}</address>{(a.isDefaultShipping || a.isDefaultBilling) && <p className="text-xs text-muted-foreground">Default {[a.isDefaultShipping && "shipping", a.isDefaultBilling && "billing"].filter(Boolean).join(" & ")}</p>}</li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Internal notes">
            <ActionForm action={addCustomerNote} submitLabel="Add note" resetOnSuccess>
              <input type="hidden" name="userId" value={u.id} />
              <textarea name="body" rows={3} required maxLength={2000} aria-label="Note" className={`${textareaCls} w-full`} />
            </ActionForm>
            <ul className="mt-4 space-y-3 text-sm">
              {u.customerNotes.map((n) => <li key={n.id} className="border-l-2 border-border pl-3"><p className="whitespace-pre-wrap">{n.body}</p><p className="text-xs text-muted-foreground">{n.author?.name ?? "Staff"} · {formatDateTime(n.createdAt)}</p></li>)}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
