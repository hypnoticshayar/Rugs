import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/currency";
import { formatAmount } from "@/lib/money";
import { toUtcInput } from "@/lib/admin-form";
import { formatDateTime } from "@/lib/utils";
import { deleteCoupon, saveCoupon } from "@/app/actions/admin/marketing";
import { ActionButton, ActionForm } from "@/components/admin/action-form";
import { Field, PageHeader, Panel, Table, Td, inputCls, textareaCls } from "@/components/admin/ui";
import { TargetPicker } from "@/components/admin/target-picker";

export const metadata: Metadata = { title: "Coupon" };

export default async function CouponPage(props: PageProps<"/admin/coupons/[id]">) {
  const { id } = await props.params;
  const [c, products, categories, settings] = await Promise.all([
    id === "new" ? null : db.coupon.findFirst({
      where: { id, deletedAt: null },
      include: { products: true, categories: true, customers: { include: { user: { select: { email: true } } } }, usages: { orderBy: { createdAt: "desc" }, take: 50, include: { order: { select: { id: true, number: true, paymentStatus: true } } } } },
    }),
    db.product.findMany({ where: { deletedAt: null }, orderBy: { title: "asc" }, select: { id: true, title: true } }),
    db.category.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    getStoreSettings(),
  ]);
  if (id !== "new" && !c) notFound();
  return (
    <div className="space-y-6">
      <Link href="/admin/coupons" className="text-sm text-muted-foreground hover:underline">← Coupons</Link>
      <PageHeader title={c ? c.code : "New coupon"} description={c ? `Redeemed ${c.usedCount} times` : undefined} actions={c && <ActionButton action={deleteCoupon.bind(null, c.id)} variant="destructive" confirmMessage="Delete this coupon?" redirectTo="/admin/coupons">Delete</ActionButton>} />
      <Panel>
        <ActionForm action={saveCoupon}>
          {c && <input type="hidden" name="id" value={c.id} />}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Code"><input name="code" required defaultValue={c?.code} className={`${inputCls} font-mono uppercase`} /></Field>
            <Field label="Internal description" className="sm:col-span-2"><input name="description" defaultValue={c?.description ?? ""} className={inputCls} /></Field>
            <Field label="Type">
              <select name="type" defaultValue={c?.type ?? "PERCENTAGE"} className={inputCls}><option value="PERCENTAGE">Percentage off</option><option value="FIXED">Fixed amount off order</option><option value="FREE_SHIPPING">Free shipping</option></select>
            </Field>
            <Field label={`Value (% or ${settings.baseCurrency})`} hint="Ignored for free shipping"><input name="value" inputMode="decimal" defaultValue={c?.value.toString() ?? ""} className={inputCls} /></Field>
            <Field label="Scope">
              <select name="scope" defaultValue={c?.scope ?? "STOREWIDE"} className={inputCls}><option value="STOREWIDE">Whole order</option><option value="PRODUCTS">Specific products</option><option value="CATEGORIES">Categories</option></select>
            </Field>
            <Field label={`Minimum subtotal (${settings.baseCurrency})`}><input name="minSubtotal" inputMode="decimal" defaultValue={c?.minSubtotal?.toString() ?? ""} className={inputCls} /></Field>
            <Field label={`Maximum discount (${settings.baseCurrency})`}><input name="maxDiscount" inputMode="decimal" defaultValue={c?.maxDiscount?.toString() ?? ""} className={inputCls} /></Field>
            <Field label="Total usage limit"><input name="usageLimit" type="number" min={1} defaultValue={c?.usageLimit ?? ""} className={inputCls} /></Field>
            <Field label="Uses per customer"><input name="perCustomerLimit" type="number" min={1} defaultValue={c ? c.perCustomerLimit ?? "" : 1} className={inputCls} /></Field>
            <Field label="Starts (UTC)"><input name="startsAt" type="datetime-local" defaultValue={toUtcInput(c?.startsAt)} className={inputCls} /></Field>
            <Field label="Expires (UTC)"><input name="endsAt" type="datetime-local" defaultValue={toUtcInput(c?.endsAt)} className={inputCls} /></Field>
          </div>
          <TargetPicker products={products} categories={categories} selectedProducts={c?.products.map((p) => p.productId) ?? []} selectedCategories={c?.categories.map((x) => x.categoryId) ?? []} />
          <Field label="Customer allow-list (emails of registered customers)" hint="Comma or line separated. Used when “Only for selected customers” is ticked.">
            <textarea name="customerEmails" rows={2} defaultValue={c?.customers.map((x) => x.user.email).join(", ")} className={textareaCls} />
          </Field>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={c?.active ?? true} /> Active</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="firstOrderOnly" defaultChecked={c?.firstOrderOnly} /> First order only</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="restrictedToCustomers" defaultChecked={c?.restrictedToCustomers} /> Only for selected customers</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="combinesWithDiscounts" defaultChecked={c?.combinesWithDiscounts} /> Can combine with automatic discounts</label>
          </div>
        </ActionForm>
      </Panel>
      {c && (
        <Panel title="Recent redemptions">
          <Table head={["Order", "Customer", "Discount", "Payment", "When"]} empty="Not redeemed yet.">
            {c.usages.map((u) => (
              <tr key={u.id}>
                <Td><Link href={`/admin/orders/${u.order.id}`} className="hover:underline">{u.order.number}</Link></Td>
                <Td>{u.email}</Td>
                <Td className="tabular-nums">{formatAmount(u.discountAmount, settings.baseCurrency)}</Td>
                <Td className="text-xs">{u.order.paymentStatus.toLowerCase()}</Td>
                <Td className="text-xs text-muted-foreground">{formatDateTime(u.createdAt)}</Td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}
    </div>
  );
}
