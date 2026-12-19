import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/currency";
import { formatAmount } from "@/lib/money";
import { toggleCoupon } from "@/app/actions/admin/marketing";
import { ActionButton } from "@/components/admin/action-form";
import { PageHeader, Pill, Table, Td } from "@/components/admin/ui";
import { windowLabel } from "@/components/admin/target-picker";

export const metadata: Metadata = { title: "Coupons" };

export default async function CouponsPage() {
  const [coupons, settings] = await Promise.all([
    db.coupon.findMany({ where: { deletedAt: null }, orderBy: [{ active: "desc" }, { createdAt: "desc" }], include: { _count: { select: { usages: true } } } }),
    getStoreSettings(),
  ]);
  return (
    <div>
      <PageHeader title="Coupons" description="Codes customers enter at checkout. One coupon per order." actions={<Link href="/admin/coupons/new" className="rounded-md bg-foreground px-4 py-2 text-sm text-background">New coupon</Link>} />
      <Table head={["Code", "Offer", "Rules", "Window", "Redemptions", ""]} empty="No coupons yet.">
        {coupons.map((c) => {
          const w = windowLabel(c.startsAt, c.endsAt);
          return (
            <tr key={c.id} className="hover:bg-muted/40">
              <Td><Link href={`/admin/coupons/${c.id}`} className="font-mono font-medium hover:underline">{c.code}</Link>{c.description && <p className="text-xs text-muted-foreground">{c.description}</p>}</Td>
              <Td>{c.type === "PERCENTAGE" ? `${Number(c.value)}% off` : c.type === "FIXED" ? `${formatAmount(c.value, settings.baseCurrency)} off` : "Free shipping"}</Td>
              <Td className="text-xs text-muted-foreground">
                {[c.minSubtotal && `min ${formatAmount(c.minSubtotal, settings.baseCurrency)}`, c.firstOrderOnly && "first order", c.restrictedToCustomers && "selected customers", c.combinesWithDiscounts ? "stacks with sales" : "not with sales", c.perCustomerLimit && `${c.perCustomerLimit}/customer`].filter(Boolean).join(" · ")}
              </Td>
              <Td>{c.active ? <Pill tone={w.tone}>{w.label}</Pill> : <Pill>Disabled</Pill>}</Td>
              <Td className="tabular-nums">{c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : ""}</Td>
              <Td><ActionButton action={toggleCoupon.bind(null, c.id, !c.active)}>{c.active ? "Disable" : "Enable"}</ActionButton></Td>
            </tr>
          );
        })}
      </Table>
    </div>
  );
}
