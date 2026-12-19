import type { Metadata } from "next";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/utils";
import { PageHeader, Pagination, Table, Td, hrefWith, inputCls } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Activity log" };
const PER_PAGE = 50;

export default async function ActivityPage(props: PageProps<"/admin/activity">) {
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const where = q ? { OR: [{ action: { contains: q, mode: "insensitive" as const } }, { entityType: { contains: q, mode: "insensitive" as const } }, { actor: { email: { contains: q, mode: "insensitive" as const } } }] } : {};
  const [logs, total] = await Promise.all([
    db.adminActivityLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE, include: { actor: { select: { name: true, email: true } } } }),
    db.adminActivityLog.count({ where }),
  ]);
  return (
    <div>
      <PageHeader title="Activity log" description="Every admin change is recorded with who made it, when and from which IP." />
      <form method="get" className="mb-4"><input name="q" defaultValue={q} placeholder="Filter by action, entity or staff email" aria-label="Filter activity" className={`${inputCls} w-80`} /></form>
      <Table head={["When", "Staff", "Action", "Entity", "Details", "IP"]} empty="No activity recorded.">
        {logs.map((l) => (
          <tr key={l.id}>
            <Td className="text-xs whitespace-nowrap text-muted-foreground">{formatDateTime(l.createdAt)}</Td>
            <Td>{l.actor?.name ?? "System"}<p className="text-xs text-muted-foreground">{l.actor?.email}</p></Td>
            <Td className="font-mono text-xs">{l.action}</Td>
            <Td className="text-xs">{l.entityType}{l.entityId && <span className="block font-mono text-muted-foreground">{l.entityId.slice(0, 12)}</span>}</Td>
            <Td className="max-w-xs truncate font-mono text-[11px] text-muted-foreground">{l.metadata ? JSON.stringify(l.metadata) : ""}</Td>
            <Td className="text-xs text-muted-foreground">{l.ipAddress ?? ""}</Td>
          </tr>
        ))}
      </Table>
      <Pagination page={page} pageCount={Math.ceil(total / PER_PAGE)} href={(n) => hrefWith("/admin/activity", sp, { page: n })} />
    </div>
  );
}
