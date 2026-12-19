import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { formatAmount } from "@/lib/money";
import { PageHeader, Panel } from "@/components/admin/ui";
import { OrderStatusPill } from "@/components/admin/status";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage(props: PageProps<"/admin/search">) {
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  if (!q) return <PageHeader title="Search" description="Use the search box above." />;
  const ci = { contains: q, mode: "insensitive" as const };
  const [orders, products, customers, requests] = await Promise.all([
    db.order.findMany({ where: { OR: [{ number: ci }, { email: ci }, { addresses: { some: { fullName: ci } } }] }, take: 10, orderBy: { createdAt: "desc" } }),
    db.product.findMany({ where: { deletedAt: null, OR: [{ title: ci }, { sku: ci }, { variants: { some: { sku: ci } } }] }, take: 10 }),
    db.user.findMany({ where: { OR: [{ name: ci }, { email: ci }] }, take: 10 }),
    db.customRugInquiry.findMany({ where: { OR: [{ number: ci }, { email: ci }, { fullName: ci }] }, take: 10 }),
  ]);
  const none = !orders.length && !products.length && !customers.length && !requests.length;
  return (
    <div className="space-y-6">
      <PageHeader title={`Results for “${q}”`} />
      {none && <p className="text-sm text-muted-foreground">Nothing found.</p>}
      {orders.length > 0 && <Panel title="Orders"><ul className="space-y-2 text-sm">{orders.map((o) => <li key={o.id} className="flex items-center gap-3"><Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">{o.number}</Link><span className="text-muted-foreground">{o.email}</span><OrderStatusPill status={o.status} /><span className="tabular-nums">{formatAmount(o.total, o.currency)}</span></li>)}</ul></Panel>}
      {products.length > 0 && <Panel title="Products"><ul className="space-y-2 text-sm">{products.map((p) => <li key={p.id}><Link href={`/admin/products/${p.id}`} className="hover:underline">{p.title}</Link> <span className="text-muted-foreground">· {p.sku}</span></li>)}</ul></Panel>}
      {customers.length > 0 && <Panel title="People"><ul className="space-y-2 text-sm">{customers.map((u) => <li key={u.id}><Link href={`/admin/customers/${u.id}`} className="hover:underline">{u.name}</Link> <span className="text-muted-foreground">· {u.email} · {u.role.toLowerCase()}</span></li>)}</ul></Panel>}
      {requests.length > 0 && <Panel title="Custom requests"><ul className="space-y-2 text-sm">{requests.map((r) => <li key={r.id}><Link href={`/admin/custom-requests/${r.id}`} className="hover:underline">{r.number}</Link> <span className="text-muted-foreground">· {r.fullName}</span></li>)}</ul></Panel>}
    </div>
  );
}
