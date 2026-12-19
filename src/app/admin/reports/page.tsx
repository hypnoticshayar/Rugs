import type { Metadata } from "next";
import { getStoreSettings } from "@/lib/currency";
import { formatMoney } from "@/lib/money";
import { countryName } from "@/lib/countries";
import { categoryPerformance, couponPerformance, customerStats, discountPerformance, parseRange, productPerformance, revenueByCountry, salesOverTime, salesSummary } from "@/lib/analytics";
import { PageHeader, Panel, RangeTabs, StatCard, Table, Td } from "@/components/admin/ui";
import { BarList, RevenueChart } from "@/components/admin/charts";

export const metadata: Metadata = { title: "Analytics & reports" };

export default async function ReportsPage(props: PageProps<"/admin/reports">) {
  const sp = await props.searchParams;
  const range = parseRange(sp, "30d");
  const [settings, summary, series, countries, products, categories, coupons, discounts, customers] = await Promise.all([
    getStoreSettings(),
    salesSummary(range),
    salesOverTime(range),
    revenueByCountry(range),
    productPerformance(range, 20),
    categoryPerformance(range),
    couponPerformance(range),
    discountPerformance(range),
    customerStats(range),
  ]);
  const cur = settings.baseCurrency;
  const m = (c: number) => formatMoney(c, cur);
  const qs = `from=${range.from.toISOString().slice(0, 10)}&to=${new Date(range.to.getTime() - 1).toISOString().slice(0, 10)}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics & reports"
        description={`${range.label} · paid orders by payment date · ${cur}`}
        actions={<RangeTabs base="/admin/reports" range={range} sp={sp} />}
      />
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="self-center text-muted-foreground">Download CSV:</span>
        <a className="rounded-md border border-border px-3 py-1.5 hover:bg-muted" href={`/api/admin/export?type=sales&${qs}`}>Sales (order lines)</a>
        <a className="rounded-md border border-border px-3 py-1.5 hover:bg-muted" href={`/api/admin/export?type=orders&${qs}`}>Orders</a>
        <a className="rounded-md border border-border px-3 py-1.5 hover:bg-muted" href="/api/admin/export?type=customers">Customers</a>
        <a className="rounded-md border border-border px-3 py-1.5 hover:bg-muted" href="/api/admin/export?type=inventory">Inventory</a>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Net revenue (after refunds)" value={m(summary.totalCollected - summary.refunds)} hint={`${summary.orders} orders`} />
        <StatCard label="Gross merchandise" value={m(summary.gross)} />
        <StatCard label="Discounts given" value={m(summary.discounts)} />
        <StatCard label="Refunds" value={m(summary.refunds)} />
        <StatCard label="Average order value" value={m(summary.aov)} />
      </div>
      <Panel><RevenueChart data={series} currency={cur} /></Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel><BarList title="Revenue by country" currency={cur} data={countries.map((c) => ({ name: countryName(c.country), value: c.revenue / 100, extra: `${c.orders} orders` }))} /></Panel>
        <Panel><BarList title="Revenue by category (primary)" currency={cur} data={categories.map((c) => ({ name: c.name, value: c.revenue / 100, extra: `${c.units} units` }))} /></Panel>
      </div>
      <Panel title="Product performance">
        <Table head={["Product", "Units sold", "Revenue"]} empty="No sales in this period.">
          {products.map((p) => <tr key={p.name}><Td>{p.name}</Td><Td className="tabular-nums">{p.units}</Td><Td className="tabular-nums">{m(p.revenue)}</Td></tr>)}
        </Table>
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Coupon performance">
          <Table head={["Code", "Uses", "Discount given", "Order revenue"]} empty="No coupon redemptions.">
            {coupons.map((c) => <tr key={c.code}><Td className="font-mono">{c.code}</Td><Td className="tabular-nums">{c.uses}</Td><Td className="tabular-nums">{m(c.discount)}</Td><Td className="tabular-nums">{m(c.revenue)}</Td></tr>)}
          </Table>
        </Panel>
        <Panel title="Automatic discount performance">
          <Table head={["Discount", "Orders", "Discount given", "Order revenue"]} empty="No discounted orders.">
            {discounts.map((d) => <tr key={d.name}><Td>{d.name}</Td><Td className="tabular-nums">{d.orders}</Td><Td className="tabular-nums">{m(d.discount)}</Td><Td className="tabular-nums">{m(d.revenue)}</Td></tr>)}
          </Table>
        </Panel>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="New registered customers" value={customers.newCustomers} />
        <StatCard label="Buying customers" value={customers.buyers} />
        <StatCard label="Repeat buyers (2+ orders in period)" value={customers.repeat} />
        <StatCard label="Shipping / tax collected" value={`${m(summary.shipping)} / ${m(summary.tax)}`} />
      </div>
    </div>
  );
}
