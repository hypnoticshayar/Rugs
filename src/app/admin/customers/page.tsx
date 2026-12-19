import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getStoreSettings } from "@/lib/currency";
import { formatMoney, toCents } from "@/lib/money";
import { SALE_STATUSES } from "@/lib/analytics";
import { formatDate } from "@/lib/utils";
import { PageHeader, Pagination, Pill, Table, Td, hrefWith, inputCls } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Customers" };
const PER_PAGE = 30;

export default async function CustomersPage(props: PageProps<"/admin/customers">) {
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.UserWhereInput = {
    role: "CUSTOMER",
    ...(q && { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }] }),
  };
  const [users, total, settings] = await Promise.all([
    db.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE, select: { id: true, name: true, email: true, emailVerified: true, disabled: true, createdAt: true } }),
    db.user.count({ where }),
    getStoreSettings(),
  ]);
  const stats = await db.order.groupBy({
    by: ["userId"],
    where: { userId: { in: users.map((u) => u.id) }, paymentStatus: { in: [...SALE_STATUSES] } },
    _count: true,
    _sum: { totalBase: true, refundedTotalBase: true },
    _max: { paidAt: true },
  });
  const byUser = new Map(stats.map((s) => [s.userId, s]));

  return (
    <div>
      <PageHeader title="Customers" description={`${total} registered customer${total === 1 ? "" : "s"}`} actions={<a href="/api/admin/export?type=customers" className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted">Export CSV</a>} />
      <form method="get" className="mb-4"><input name="q" defaultValue={q} placeholder="Search name, email or phone" aria-label="Search customers" className={`${inputCls} w-72`} /></form>
      <Table head={["Customer", "Joined", "Orders", "Lifetime spend", "Last order", "Status"]} empty="No customers found.">
        {users.map((u) => {
          const s = byUser.get(u.id);
          return (
            <tr key={u.id} className="hover:bg-muted/40">
              <Td><Link href={`/admin/customers/${u.id}`} className="font-medium hover:underline">{u.name}</Link><p className="text-xs text-muted-foreground">{u.email}</p></Td>
              <Td className="text-xs">{formatDate(u.createdAt)}</Td>
              <Td className="tabular-nums">{s?._count ?? 0}</Td>
              <Td className="tabular-nums">{formatMoney(toCents(s?._sum.totalBase ?? 0) - toCents(s?._sum.refundedTotalBase ?? 0), settings.baseCurrency)}</Td>
              <Td className="text-xs">{s?._max.paidAt ? formatDate(s._max.paidAt) : "—"}</Td>
              <Td>{u.disabled ? <Pill tone="bad">Disabled</Pill> : u.emailVerified ? <Pill tone="good">Verified</Pill> : <Pill tone="warn">Unverified</Pill>}</Td>
            </tr>
          );
        })}
      </Table>
      <Pagination page={page} pageCount={Math.ceil(total / PER_PAGE)} href={(n) => hrefWith("/admin/customers", sp, { page: n })} />
    </div>
  );
}
