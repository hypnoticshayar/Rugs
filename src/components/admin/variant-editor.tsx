import { saveVariant, deleteVariant } from "@/app/actions/admin/products";
import { ActionButton, ActionForm } from "@/components/admin/action-form";
import { Field, inputCls } from "@/components/admin/ui";

type Variant = {
  id: string; name: string; sku: string; size: string | null; color: string | null; price: { toString(): string }; compareAtPrice: { toString(): string } | null;
  weightKg: { toString(): string } | null; productionDays: number | null; sortOrder: number; active: boolean;
  inventory: { quantity: number; reserved: number; lowStockThreshold: number; trackInventory: boolean; allowBackorder: boolean } | null;
};

function VariantFields({ v, productId, baseCurrency }: { v?: Variant; productId: string; baseCurrency: string }) {
  return (
    <>
      <input type="hidden" name="productId" value={productId} />
      {v && <input type="hidden" name="variantId" value={v.id} />}
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Size name (shown to customers)"><input name="name" required defaultValue={v?.name} placeholder="5 × 8 ft" className={inputCls} /></Field>
        <Field label="SKU" hint={v ? undefined : "Leave blank to generate."}><input name="sku" required={Boolean(v)} defaultValue={v?.sku} className={inputCls} /></Field>
        <Field label="Size for filters" hint="Defaults to the size name."><input name="size" defaultValue={v?.size ?? ""} className={inputCls} /></Field>
        <Field label="Colour"><input name="color" defaultValue={v?.color ?? ""} className={inputCls} /></Field>
        <Field label={`Price (${baseCurrency})`}><input name="price" required inputMode="decimal" defaultValue={v?.price.toString()} className={inputCls} /></Field>
        <Field label="Compare-at price"><input name="compareAtPrice" inputMode="decimal" defaultValue={v?.compareAtPrice?.toString() ?? ""} className={inputCls} /></Field>
        <Field label="Weight kg (override)"><input name="weightKg" inputMode="decimal" defaultValue={v?.weightKg?.toString() ?? ""} className={inputCls} /></Field>
        <Field label="Production days (override)"><input name="productionDays" type="number" min={0} defaultValue={v?.productionDays ?? ""} className={inputCls} /></Field>
        <Field label="Stock on hand" hint={v?.inventory?.reserved ? `${v.inventory.reserved} reserved by unpaid checkouts` : undefined}><input name="quantity" type="number" min={0} required defaultValue={v?.inventory?.quantity ?? 0} className={inputCls} /></Field>
        <Field label="Low-stock alert at"><input name="lowStockThreshold" type="number" min={0} defaultValue={v?.inventory?.lowStockThreshold ?? 2} className={inputCls} /></Field>
        <Field label="Sort order"><input name="sortOrder" type="number" min={0} defaultValue={v?.sortOrder ?? 0} className={inputCls} /></Field>
        <Field label="Stock change note"><input name="stockNote" maxLength={200} className={inputCls} placeholder="Optional reason" /></Field>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={v?.active ?? true} /> Active</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="trackInventory" defaultChecked={v?.inventory?.trackInventory ?? true} /> Track inventory</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="allowBackorder" defaultChecked={v?.inventory?.allowBackorder ?? false} /> Allow orders when out of stock</label>
      </div>
    </>
  );
}

export function VariantEditor({ productId, variants, baseCurrency }: { productId: string; variants: Variant[]; baseCurrency: string }) {
  return (
    <div className="space-y-3">
      {variants.map((v) => (
        <details key={v.id} className="rounded-md border border-border">
          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
            <span className="font-medium">{v.name} <span className="font-normal text-muted-foreground">· {v.sku}{!v.active && " · inactive"}</span></span>
            <span className="tabular-nums text-muted-foreground">
              {baseCurrency} {v.price.toString()} · {v.inventory?.trackInventory ? `${Math.max(0, v.inventory.quantity - v.inventory.reserved)} available` : "untracked"}
            </span>
          </summary>
          <div className="border-t border-border p-4">
            <ActionForm action={saveVariant} submitLabel="Save size" footer={<ActionButton action={deleteVariant.bind(null, productId, v.id)} variant="ghost" confirmMessage="Delete this variant? (Variants with past orders are deactivated instead.)">Delete</ActionButton>}>
              <VariantFields v={v} productId={productId} baseCurrency={baseCurrency} />
            </ActionForm>
          </div>
        </details>
      ))}
      <details className="rounded-md border border-dashed border-border">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">+ Add another size with its own price</summary>
        <div className="border-t border-border p-4">
          <ActionForm action={saveVariant} submitLabel="Add size" resetOnSuccess>
            <VariantFields productId={productId} baseCurrency={baseCurrency} />
          </ActionForm>
        </div>
      </details>
    </div>
  );
}
