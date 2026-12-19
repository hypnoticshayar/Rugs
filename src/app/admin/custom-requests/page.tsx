import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { InquiryStatus } from "@/generated/prisma/enums";
import { countryName } from "@/lib/countries";
import { formatDate } from "@/lib/utils";
import { PageHeader, Pagination, Pill, Table, Td, hrefWith } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Custom requests" };
const PER_PAGE = 30;
const INQUIRY_TONES = { NEW: "warn", CONTACTED: "info", QUOTED: "info", APPROVED: "good", REJECTED: "neutral", CONVERTED: "good" } as const;

export default async function RequestsPage(props: PageProps<"/admin/custom-requests">) {
  const sp = await props.searchParams;
  const status = typeof sp.status === "string" && sp.status in InquiryStatus ? (sp.status as InquiryStatus) : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const where = status ? { status } : {};
  const [rows, total] = await Promise.all([
    db.customRugInquiry.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE, include: { _count: { select: { quotes: true } } } }),
    db.customRugInquiry.count({ where }),
  ]);
  return (
    <div>
      <PageHeader title="Custom rug requests" description="Enquiries from the custom rug form. Send a quote to let the customer pay online." />
      <div className="mb-4 flex flex-wrap gap-1 text-sm">
        <Link href="/admin/custom-requests" className={`rounded-md px-3 py-1.5 ${!status ? "bg-foreground text-background" : "hover:bg-muted"}`}>All</Link>
        {Object.keys(InquiryStatus).map((s) => <Link key={s} href={`/admin/custom-requests?status=${s}`} className={`rounded-md px-3 py-1.5 capitalize ${status === s ? "bg-foreground text-background" : "hover:bg-muted"}`}>{s.toLowerCase()}</Link>)}
      </div>
      <Table head={["Request", "Customer", "Country", "Size / shape", "Budget", "Status", "Received"]} empty="No requests.">
        {rows.map((r) => (
          <tr key={r.id} className="hover:bg-muted/40">
            <Td><Link href={`/admin/custom-requests/${r.id}`} className="font-medium hover:underline">{r.number}</Link>{r._count.quotes > 0 && <p className="text-xs text-muted-foreground">{r._count.quotes} quote{r._count.quotes > 1 && "s"}</p>}</Td>
            <Td>{r.fullName}<p className="text-xs text-muted-foreground">{r.email}</p></Td>
            <Td>{countryName(r.country)}</Td>
            <Td className="text-xs">{[r.preferredSize, r.preferredShape].filter(Boolean).join(" · ") || "—"}</Td>
            <Td className="text-xs">{r.budgetRange ?? "—"}</Td>
            <Td><Pill tone={INQUIRY_TONES[r.status]}>{r.status.toLowerCase()}</Pill></Td>
            <Td className="text-xs text-muted-foreground">{formatDate(r.createdAt)}</Td>
          </tr>
        ))}
      </Table>
      <Pagination page={page} pageCount={Math.ceil(total / PER_PAGE)} href={(n) => hrefWith("/admin/custom-requests", sp, { page: n })} />
    </div>
  );
}
