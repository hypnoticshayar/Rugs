import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/currency";
import { toUtcInput } from "@/lib/admin-form";
import { deleteDiscount, saveDiscount } from "@/app/actions/admin/marketing";
import { ActionButton, ActionForm } from "@/components/admin/action-form";
import { Field, PageHeader, Panel, inputCls } from "@/components/admin/ui";
import { TargetPicker } from "@/components/admin/target-picker";

export const metadata: Metadata = { title: "Discount" };

export default async function DiscountPage(props: PageProps<"/admin/discounts/[id]">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const [d, products, categories, campaigns, settings] = await Promise.all([
    id === "new" ? null : db.discount.findFirst({ where: { id, deletedAt: null }, include: { products: true, categories: true } }),
    db.product.findMany({ where: { deletedAt: null }, orderBy: { title: "asc" }, select: { id: true, title: true } }),
    db.category.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.saleCampaign.findMany({ orderBy: { startsAt: "desc" }, select: { id: true, name: true } }),
    getStoreSettings(),
  ]);
  if (id !== "new" && !d) notFound();
  const presetCampaign = typeof sp.campaign === "string" ? sp.campaign : "";
  return (
    <div className="space-y-6">
      <Link href="/admin/discounts" className="text-sm text-muted-foreground hover:underline">← Discounts</Link>
      <PageHeader title={d ? d.name : "New discount"} description={d ? `Used ${d.usedCount} times` : undefined} actions={d && <ActionButton action={deleteDiscount.bind(null, d.id)} variant="destructive" confirmMessage="Delete this discount?" redirectTo="/admin/discounts">Delete</ActionButton>} />
      <Panel>
        <ActionForm action={saveDiscount}>
          {d && <input type="hidden" name="id" value={d.id} />}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Name (shown to customers)" className="sm:col-span-2"><input name="name" required defaultValue={d?.name} className={inputCls} /></Field>
            <Field label="Campaign">
              <select name="campaignId" defaultValue={d?.campaignId ?? presetCampaign} className={inputCls}><option value="">None</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            </Field>
            <Field label="Type">
              <select name="valueType" defaultValue={d?.valueType ?? "PERCENTAGE"} className={inputCls}>
                <option value="PERCENTAGE">Percentage off</option><option value="FIXED">Fixed amount off each item</option><option value="BUY_X_GET_Y">Buy X get Y</option>
              </select>
            </Field>
            <Field label={`Value (% or ${settings.baseCurrency})`} hint="For Buy X get Y: % off the free items (100 = free)"><input name="value" required inputMode="decimal" defaultValue={d?.value.toString()} className={inputCls} /></Field>
            <Field label="Priority" hint="Higher wins on ties"><input name="priority" type="number" min={0} defaultValue={d?.priority ?? 0} className={inputCls} /></Field>
            <Field label="Buy quantity (X)"><input name="buyQuantity" type="number" min={1} defaultValue={d?.buyQuantity ?? ""} className={inputCls} /></Field>
            <Field label="Get quantity (Y)"><input name="getQuantity" type="number" min={1} defaultValue={d?.getQuantity ?? ""} className={inputCls} /></Field>
            <Field label="Scope">
              <select name="scope" defaultValue={d?.scope ?? "STOREWIDE"} className={inputCls}><option value="STOREWIDE">Storewide</option><option value="PRODUCTS">Specific products</option><option value="CATEGORIES">Categories</option></select>
            </Field>
            <Field label={`Minimum order subtotal (${settings.baseCurrency})`}><input name="minSubtotal" inputMode="decimal" defaultValue={d?.minSubtotal?.toString() ?? ""} className={inputCls} /></Field>
            <Field label={`Maximum discount (${settings.baseCurrency})`}><input name="maxDiscount" inputMode="decimal" defaultValue={d?.maxDiscount?.toString() ?? ""} className={inputCls} /></Field>
            <Field label="Eligible customers">
              <select name="customerEligibility" defaultValue={d?.customerEligibility ?? "ALL"} className={inputCls}><option value="ALL">Everyone</option><option value="REGISTERED">Signed-in customers</option><option value="FIRST_ORDER">First order only</option></select>
            </Field>
            <Field label="Total usage limit (orders)"><input name="usageLimit" type="number" min={1} defaultValue={d?.usageLimit ?? ""} className={inputCls} /></Field>
            <Field label="Starts (UTC)"><input name="startsAt" type="datetime-local" defaultValue={toUtcInput(d?.startsAt)} className={inputCls} /></Field>
            <Field label="Ends (UTC)"><input name="endsAt" type="datetime-local" defaultValue={toUtcInput(d?.endsAt)} className={inputCls} /></Field>
          </div>
          <TargetPicker products={products} categories={categories} selectedProducts={d?.products.map((p) => p.productId) ?? []} selectedCategories={d?.categories.map((c) => c.categoryId) ?? []} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={d?.active ?? true} /> Active</label>
        </ActionForm>
      </Panel>
    </div>
  );
}
