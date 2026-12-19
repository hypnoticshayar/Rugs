import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader, Pill, Table, Td } from "@/components/admin/ui";
import { windowLabel } from "@/components/admin/target-picker";

export const metadata: Metadata = { title: "Sale campaigns" };

export default async function CampaignsPage() {
  const campaigns = await db.saleCampaign.findMany({ orderBy: { startsAt: "desc" }, include: { _count: { select: { discounts: true } } } });
  return (
    <div>
      <PageHeader title="Sale campaigns" description="Group discounts under a named sale with its own landing page, banner and optional countdown." actions={<Link href="/admin/campaigns/new" className="rounded-md bg-foreground px-4 py-2 text-sm text-background">New campaign</Link>} />
      <Table head={["Campaign", "Status", "Window", "Discounts", "Homepage", "Countdown"]} empty="No campaigns yet.">
        {campaigns.map((c) => {
          const w = windowLabel(c.startsAt, c.endsAt);
          return (
            <tr key={c.id} className="hover:bg-muted/40">
              <Td><Link href={`/admin/campaigns/${c.id}`} className="font-medium hover:underline">{c.name}</Link><p className="text-xs text-muted-foreground">/sale/{c.slug}</p></Td>
              <Td><Pill tone={c.status === "ACTIVE" ? "good" : c.status === "SCHEDULED" ? "info" : "neutral"}>{c.status.toLowerCase()}</Pill></Td>
              <Td>{c.status === "ACTIVE" || c.status === "SCHEDULED" ? <Pill tone={w.tone}>{w.label}</Pill> : <span className="text-xs text-muted-foreground">{c.startsAt.toISOString().slice(0, 10)} → {c.endsAt?.toISOString().slice(0, 10) ?? "open"}</span>}</Td>
              <Td className="tabular-nums">{c._count.discounts}</Td>
              <Td>{c.showOnHomepage ? "Yes" : "No"}</Td>
              <Td>{c.showCountdown && c.endsAt ? "Yes" : "No"}</Td>
            </tr>
          );
        })}
      </Table>
    </div>
  );
}
