import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import { formatMoney, toCents } from "@/lib/money";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/constants";
import { countryName } from "@/lib/countries";
import { formatDateTime } from "@/lib/utils";
import { PageHeader, Pagination, Table, Td, hrefWith, inputCls } from "@/components/admin/ui";
import { OrderStatusPill, PaymentStatusPill } from "@/components/admin/status";

export const metadata: Metadata = { title: "Orders" };
const PER_PAGE = 25;

const VIEWS: Record<string, Prisma.OrderWhereInput> = {
  all: {},
  open: { status: { in: ["PAYMENT_CONFIRMED", "PROCESSING", "IN_PRODUCTION", "QUALITY_INSPECTION", "READY_FOR_DISPATCH", "ON_HOLD"] } },
  shipping: { status: { in: ["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY"] } },
  returns: { status: { in: ["RETURN_REQUESTED", "RETURNED"] } },
};

export default async function OrdersPage(props: PageProps<"/admin/orders">) {
  const sp = await props.searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const q = str("q").trim();
  const view = VIEWS[str("view")] ? str("view") : "all";
  const status = str("status") in OrderStatus ? (str("status") as OrderStatus) : undefined;
  const payment = str("payment") in PaymentStatus ? (str("payment") as PaymentStatus) : undefined;
  const country = str("country").toUpperCase().slice(0, 2);
  const page = Math.max(1, Number(str("page")) || 1);

  const where: Prisma.OrderWhereInput = {
    ...VIEWS[view],
    ...(status && { status }),
    ...(payment && { paymentStatus: payment }),
    ...(country && { shippingCountry: country }),
    ...(q && {
      OR: [
        { number: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { addresses: { some: { fullName: { contains: q, mode: "insensitive" } } } },
        { shipments: { some: { trackingNumber: { contains: q, mode: "insensitive" } } } },
      ],
    }),
  };
  const [orders, total, countries] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { addresses: { where: { type: "SHIPPING" }, select: { fullName: true } }, _count: { select: { items: true } } },
    }),
    db.order.count({ where }),
    db.order.groupBy({ by: ["shippingCountry"], _count: true, orderBy: { shippingCountry: "asc" } }),
  ]);

  return (
    <div>
      <PageHeader
        title="Orders"
        description={`${total} order${total === 1 ? "" : "s"}`}
        actions={<a href={`/api/admin/export?type=orders${status ? `&status=${status}` : ""}`} className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted">Export CSV</a>}
      />
      <div className="mb-4 flex flex-wrap gap-1 text-sm">
        {Object.keys(VIEWS).map((v) => (
          <Link key={v} href={hrefWith("/admin/orders", {}, { view: v === "all" ? null : v })} className={`rounded-md px-3 py-1.5 capitalize ${view === v ? "bg-foreground text-background" : "hover:bg-muted"}`}>
            {v === "open" ? "To fulfil" : v}
          </Link>
        ))}
      </div>
      <form className="mb-4 flex flex-wrap gap-2" method="get">
        {view !== "all" && <input type="hidden" name="view" value={view} />}
        <input name="q" defaultValue={q} placeholder="Order #, email, name, tracking…" className={`${inputCls} w-64`} aria-label="Search orders" />
        <select name="status" defaultValue={status ?? ""} className={inputCls} aria-label="Order status">
          <option value="">All statuses</option>
          {Object.keys(OrderStatus).map((s) => <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>)}
        </select>
        <select name="payment" defaultValue={payment ?? ""} className={inputCls} aria-label="Payment status">
          <option value="">All payments</option>
          {Object.keys(PaymentStatus).map((s) => <option key={s} value={s}>{PAYMENT_STATUS_LABELS[s]}</option>)}
        </select>
        <select name="country" defaultValue={country} className={inputCls} aria-label="Country">
          <option value="">All countries</option>
          {countries.map((c) => <option key={c.shippingCountry} value={c.shippingCountry}>{countryName(c.shippingCountry)} ({c._count})</option>)}
        </select>
        <button className="rounded-md bg-foreground px-4 text-sm text-background">Filter</button>
        {(q || status || payment || country) && <Link href="/admin/orders" className="self-center text-sm underline">Clear</Link>}
      </form>
      <Table head={["Order", "Customer", "Destination", "Items", "Status", "Payment", "Total", "Placed"]} empty="No orders match these filters.">
        {orders.map((o) => (
          <tr key={o.id} className="hover:bg-muted/40">
            <Td className="whitespace-nowrap"><Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">{o.number}</Link></Td>
            <Td><p>{o.addresses[0]?.fullName ?? "—"}</p><p className="text-xs text-muted-foreground">{o.email}</p></Td>
            <Td>{countryName(o.shippingCountry)}</Td>
            <Td className="tabular-nums">{o._count.items}</Td>
            <Td><OrderStatusPill status={o.status} /></Td>
            <Td><PaymentStatusPill status={o.paymentStatus} /></Td>
            <Td className="tabular-nums whitespace-nowrap">{formatMoney(toCents(o.total), o.currency)}</Td>
            <Td className="text-xs whitespace-nowrap text-muted-foreground">{formatDateTime(o.createdAt)}</Td>
          </tr>
        ))}
      </Table>
      <Pagination page={page} pageCount={Math.ceil(total / PER_PAGE)} href={(p) => hrefWith("/admin/orders", sp, { page: p })} />
    </div>
  );
}
