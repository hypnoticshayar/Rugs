import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/currency";
import { formatAmount } from "@/lib/money";
import { toggleDiscount } from "@/app/actions/admin/marketing";
import { ActionButton } from "@/components/admin/action-form";
import { PageHeader, Pill, Table, Td } from "@/components/admin/ui";
import { windowLabel } from "@/components/admin/target-picker";

export const metadata: Metadata = { title: "Discounts" };

export default async function DiscountsPage() {
  const [discounts, settings] = await Promise.all([
    db.discount.findMany({ where: { deletedAt: null }, orderBy: [{ active: "desc" }, { createdAt: "desc" }], include: { campaign: { select: { name: true } }, _count: { select: { products: true, categories: true } } } }),
    getStoreSettings(),
  ]);
  return (
    <div>
      <PageHeader title="Automatic discounts" description="Applied at checkout without a code. Each cart line gets at most one automatic discount (the best saving)." actions={<Link href="/admin/discounts/new" className="rounded-md bg-foreground px-4 py-2 text-sm text-background">New discount</Link>} />
      <Table head={["Discount", "Value", "Applies to", "Window", "Used", ""]} empty="No discounts yet.">
        {discounts.map((d) => {
          const w = windowLabel(d.startsAt, d.endsAt);
          return (
            <tr key={d.id} className="hover:bg-muted/40">
              <Td><Link href={`/admin/discounts/${d.id}`} className="font-medium hover:underline">{d.name}</Link>{d.campaign && <p className="text-xs text-muted-foreground">Campaign: {d.campaign.name}</p>}</Td>
              <Td>{d.valueType === "PERCENTAGE" ? `${Number(d.value)}% off` : d.valueType === "FIXED" ? `${formatAmount(d.value, settings.baseCurrency)} off each` : `Buy ${d.buyQuantity} get ${d.getQuantity} at ${Number(d.value)}% off`}</Td>
              <Td className="text-xs">{d.scope === "STOREWIDE" ? "Storewide" : d.scope === "PRODUCTS" ? `${d._count.products} products` : `${d._count.categories} categories`}{d.customerEligibility !== "ALL" && ` · ${d.customerEligibility.replace("_", " ").toLowerCase()}`}</Td>
              <Td>{d.active ? <Pill tone={w.tone}>{w.label}</Pill> : <Pill>Disabled</Pill>}</Td>
              <Td className="tabular-nums">{d.usedCount}{d.usageLimit ? ` / ${d.usageLimit}` : ""}</Td>
              <Td><ActionButton action={toggleDiscount.bind(null, d.id, !d.active)}>{d.active ? "Disable" : "Enable"}</ActionButton></Td>
            </tr>
          );
        })}
      </Table>
    </div>
  );
}
