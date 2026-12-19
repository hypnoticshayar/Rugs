import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/currency";
import { formatMoney, toCents } from "@/lib/money";
import { expirePendingOrders } from "@/lib/orders";
import { parseRange, productPerformance, salesOverTime, salesSummary, customerStats, salesWhere } from "@/lib/analytics";
import { formatDateTime } from "@/lib/utils";
import { PageHeader, Panel, RangeTabs, StatCard, Table, Td } from "@/components/admin/ui";
import { BarList, RevenueChart } from "@/components/admin/charts";
import { OrderStatusPill, PaymentStatusPill } from "@/components/admin/status";

export const metadata: Metadata = { title: "Dashboard" };

const IN_PROGRESS = ["PAYMENT_CONFIRMED", "PROCESSING", "IN_PRODUCTION", "QUALITY_INSPECTION", "READY_FOR_DISPATCH"] as const;

export default async function AdminDashboard(props: PageProps<"/admin">) {
  const sp = await props.searchParams;
  const range = parseRange(sp, "30d");
  // Opportunistically release stale checkout reservations (the cron job does this too).
  await expirePendingOrders().catch(() => 0);

  const settings = await getStoreSettings();
  const base = settings.baseCurrency;
  const now = new Date();
  const today = parseRange({ range: "today" }, "today", now);
  const week = parseRange({ range: "7d" }, "7d", now);
  const month = parseRange({ range: "month" }, "month", now);

  const [summary, todayS, weekS, monthS, series, top, customers, counts, recent, lowStock, outOfStock, newRequests] = await Promise.all([
    salesSummary(range),
    salesSummary(today),
    salesSummary(week),
    salesSummary(month),
    salesOverTime(range),
    productPerformance(range, 8),
    customerStats(range),
    Promise.all([
      db.order.count({ where: { status: "PENDING_PAYMENT" } }),
      db.order.count({ where: { status: { in: [...IN_PROGRESS] } } }),
      db.order.count({ where: { status: { in: ["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY"] } } }),
      db.order.count({ where: { status: "DELIVERED", deliveredAt: { gte: range.from, lt: range.to } } }),
      db.order.count({ where: { status: "CANCELLED", cancelledAt: { gte: range.from, lt: range.to } } }),
      db.order.count({ where: { ...salesWhere(range), paymentStatus: { in: ["PARTIALLY_REFUNDED", "REFUNDED"] } } }),
    ]),
    db.order.findMany({ where: { status: { not: "PENDING_PAYMENT" } }, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, number: true, email: true, status: true, paymentStatus: true, total: true, currency: true, createdAt: true, shippingCountry: true } }),
    db.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*)::bigint AS count FROM "Inventory" i JOIN "ProductVariant" v ON v.id = i."variantId" WHERE i."trackInventory" AND v.active AND (i.quantity - i.reserved) > 0 AND (i.quantity - i.reserved) <= i."lowStockThreshold"`,
    db.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*)::bigint AS count FROM "Inventory" i JOIN "ProductVariant" v ON v.id = i."variantId" WHERE i."trackInventory" AND NOT i."allowBackorder" AND v.active AND (i.quantity - i.reserved) <= 0`,
    db.customRugInquiry.count({ where: { status: "NEW" } }),
  ]);
  const [pending, inProgress, shipped, delivered, cancelled, refunded] = counts;
  const m = (c: number) => formatMoney(c, base);

  return (
    <div className="space-y-8">
      <PageHeader title="Dashboard" description={`Sales figures in ${base}, based on captured payments.`} actions={<RangeTabs base="/admin" range={range} sp={sp} />} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Revenue today" value={m(todayS.totalCollected - todayS.refunds)} hint={`${todayS.orders} paid orders`} />
        <StatCard label="Revenue — last 7 days" value={m(weekS.totalCollected - weekS.refunds)} hint={`${weekS.orders} paid orders`} />
        <StatCard label="Revenue — this month" value={m(monthS.totalCollected - monthS.refunds)} hint={`${monthS.orders} paid orders`} />
        <StatCard label={`Average order value · ${range.label}`} value={m(summary.aov)} hint={`${summary.orders} paid orders`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2"><RevenueChart data={series} currency={base} title={`Net revenue · ${range.label}`} /></Panel>
        <Panel title={`Breakdown · ${range.label}`}>
          <dl className="space-y-2.5 text-sm">
            {[
              ["Gross merchandise", m(summary.gross)],
              ["Discounts", summary.discounts ? `−${m(summary.discounts)}` : m(0)],
              ["Shipping collected", m(summary.shipping)],
              ["Tax collected", m(summary.tax)],
              ["Refunds", summary.refunds ? `−${m(summary.refunds)}` : m(0)],
              ["Net merchandise sales", m(summary.net)],
            ].map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted-foreground">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}
            <div className="border-t border-border pt-2.5" />
            {[
              ["New customers", customers.newCustomers],
              ["Buying customers", customers.buyers],
              ["Repeat buyers in period", customers.repeat],
              ["Total registered customers", customers.total],
            ].map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted-foreground">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}
          </dl>
        </Panel>
      </div>

      <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
        {[
          ["Awaiting payment", pending, "/admin/orders?status=PENDING_PAYMENT"],
          ["To fulfil", inProgress, "/admin/orders?view=open"],
          ["In transit", shipped, "/admin/orders?view=shipping"],
          [`Delivered · ${range.label}`, delivered, "/admin/orders?status=DELIVERED"],
          [`Cancelled · ${range.label}`, cancelled, "/admin/orders?status=CANCELLED"],
          [`Refunded · ${range.label}`, refunded, "/admin/orders?payment=REFUNDED"],
        ].map(([label, value, href]) => (
          <Link key={String(label)} href={String(href)} className="rounded-lg border border-border bg-card p-4 transition-colors hover:border-brand-soft">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-xl font-medium tabular-nums">{value}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2" title="Recent orders" action={<Link href="/admin/orders" className="text-xs underline">View all</Link>}>
          <Table head={["Order", "Customer", "Status", "Payment", "Total", "Placed"]} empty="No orders yet.">
            {recent.map((o) => (
              <tr key={o.id} className="hover:bg-muted/40">
                <Td className="whitespace-nowrap"><Link href={`/admin/orders/${o.id}`} className="font-medium underline-offset-2 hover:underline">{o.number}</Link></Td>
                <Td className="max-w-[180px] truncate">{o.email}</Td>
                <Td><OrderStatusPill status={o.status} /></Td>
                <Td><PaymentStatusPill status={o.paymentStatus} /></Td>
                <Td className="tabular-nums">{formatMoney(toCents(o.total), o.currency)}</Td>
                <Td className="text-xs whitespace-nowrap text-muted-foreground">{formatDateTime(o.createdAt)}</Td>
              </tr>
            ))}
          </Table>
        </Panel>
        <div className="space-y-4">
          <Panel title="Attention">
            <ul className="space-y-2 text-sm">
              <li className="flex justify-between"><Link href="/admin/inventory?view=low" className="hover:underline">Low-stock variants</Link><span className="tabular-nums">{Number(lowStock[0]?.count ?? 0)}</span></li>
              <li className="flex justify-between"><Link href="/admin/inventory?view=out" className="hover:underline">Out-of-stock variants</Link><span className="tabular-nums">{Number(outOfStock[0]?.count ?? 0)}</span></li>
              <li className="flex justify-between"><Link href="/admin/custom-requests?status=NEW" className="hover:underline">New custom rug requests</Link><span className="tabular-nums">{newRequests}</span></li>
            </ul>
          </Panel>
          <Panel><BarList title={`Best sellers · ${range.label}`} currency={base} data={top.map((p) => ({ name: p.name, value: p.revenue / 100, extra: `${p.units} sold` }))} /></Panel>
        </div>
      </div>
    </div>
  );
}
