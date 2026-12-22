import { RUG_COLORS, RUG_MATERIALS, RUG_SHAPES, RUG_STYLES, ROOMS } from "@/lib/constants";
import { saveProduct } from "@/app/actions/admin/products";
import { ActionForm } from "@/components/admin/action-form";
import { Field, Panel, inputCls, textareaCls } from "@/components/admin/ui";
import { NewProductPhotos } from "@/components/admin/new-product-photos";

type ProductLike = {
  id: string; title: string; slug: string; sku: string; shortDescription: string | null; description: string; specifications: unknown;
  material: string | null; shape: string | null; style: string | null; colors: string[]; rooms: string[]; pileHeight: string | null; backing: string | null;
  dimensions: string | null; craftsmanship: string | null; careInstructions: string | null; weightKg: { toString(): string }; availability: string;
  productionDays: number; status: string; featured: boolean; bestSeller: boolean; newArrival: boolean; allowCustomSize: boolean;
  shippingProfileId: string | null; seoTitle: string | null; seoDescription: string | null;
  categories: { categoryId: string }[]; tags: { name: string }[];
};

export function ProductForm({
  product,
  categories,
  profiles,
  baseCurrency,
}: {
  product?: ProductLike;
  categories: { id: string; name: string; parentId: string | null }[];
  profiles: { id: string; name: string; isDefault: boolean }[];
  baseCurrency: string;
}) {
  const specs = Array.isArray(product?.specifications) ? (product!.specifications as { label: string; value: string }[]).map((s) => `${s.label}: ${s.value}`).join("\n") : "";
  const selectedCats = new Set(product?.categories.map((c) => c.categoryId));
  const sorted = [...categories.filter((c) => !c.parentId), ...categories.filter((c) => c.parentId)];
  return (
    <ActionForm action={saveProduct} submitLabel={product ? "Save product" : "Create product"}>
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title="Basics">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Title" className="sm:col-span-2"><input name="title" required maxLength={200} defaultValue={product?.title} className={inputCls} /></Field>
              <Field label="URL slug" hint="Leave blank to generate from the title."><input name="slug" defaultValue={product?.slug} className={inputCls} /></Field>
              <Field label="Product SKU"><input name="sku" required defaultValue={product?.sku} className={inputCls} /></Field>
              <Field label="Short description" className="sm:col-span-2"><input name="shortDescription" maxLength={400} defaultValue={product?.shortDescription ?? ""} className={inputCls} /></Field>
              <Field label="Full description (Markdown)" className="sm:col-span-2"><textarea name="description" rows={8} defaultValue={product?.description} className={textareaCls} /></Field>
              <Field label="Specifications" hint="One per line, as “Label: value”." className="sm:col-span-2"><textarea name="specifications" rows={4} defaultValue={specs} className={textareaCls} /></Field>
            </div>
          </Panel>

          {!product && (
            <Panel title="Photos">
              <NewProductPhotos />
            </Panel>
          )}

          {!product && (
            <Panel title="Price & first size">
              <p className="mb-4 text-xs text-muted-foreground">Prices are in the store base currency ({baseCurrency}). You can add more sizes after creating the product.</p>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={`Price (${baseCurrency})`}><input name="price" inputMode="decimal" required className={inputCls} /></Field>
                <Field label="Compare-at price" hint="Optional original price, shows as a sale."><input name="compareAtPrice" inputMode="decimal" className={inputCls} /></Field>
                <Field label="Stock on hand" hint="Tracked for ready-to-ship rugs."><input name="stock" type="number" min={0} defaultValue={0} className={inputCls} /></Field>
              </div>
            </Panel>
          )}

          <Panel title="Rug details">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Material"><input name="material" list="materials" defaultValue={product?.material ?? ""} className={inputCls} /></Field>
              <Field label="Shape">
                <select name="shape" defaultValue={product?.shape ?? ""} className={inputCls}><option value="">—</option>{RUG_SHAPES.map((s) => <option key={s}>{s}</option>)}</select>
              </Field>
              <Field label="Style">
                <select name="style" defaultValue={product?.style ?? ""} className={inputCls}><option value="">—</option>{RUG_STYLES.map((s) => <option key={s}>{s}</option>)}</select>
              </Field>
              <Field label="Dimensions"><input name="dimensions" defaultValue={product?.dimensions ?? ""} className={inputCls} placeholder="e.g. 5 × 8 ft (152 × 244 cm)" /></Field>
              <Field label="Pile height"><input name="pileHeight" defaultValue={product?.pileHeight ?? ""} className={inputCls} /></Field>
              <Field label="Backing"><input name="backing" defaultValue={product?.backing ?? ""} className={inputCls} /></Field>
              <Field label="Weight (kg, for shipping)"><input name="weightKg" inputMode="decimal" required defaultValue={product?.weightKg.toString() ?? "0"} className={inputCls} /></Field>
              <Field label="Availability">
                <select name="availability" defaultValue={product?.availability ?? "MADE_TO_ORDER"} className={inputCls}><option value="MADE_TO_ORDER">Made to order</option><option value="READY_TO_SHIP">Ready to ship</option></select>
              </Field>
              <Field label="Production time (business days)"><input name="productionDays" type="number" min={0} max={365} defaultValue={product?.productionDays ?? 21} className={inputCls} /></Field>
            </div>
            <datalist id="materials">{RUG_MATERIALS.map((m) => <option key={m} value={m} />)}</datalist>
            <fieldset className="mt-5">
              <legend className="mb-2 text-xs font-medium text-muted-foreground">Colours</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                {RUG_COLORS.map((c) => <label key={c} className="flex items-center gap-1.5"><input type="checkbox" name="colors[]" value={c} defaultChecked={product?.colors.includes(c)} />{c}</label>)}
              </div>
            </fieldset>
            <fieldset className="mt-5">
              <legend className="mb-2 text-xs font-medium text-muted-foreground">Rooms</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                {ROOMS.map((r) => <label key={r} className="flex items-center gap-1.5"><input type="checkbox" name="rooms[]" value={r} defaultChecked={product?.rooms.includes(r)} />{r}</label>)}
              </div>
            </fieldset>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Craftsmanship notes"><textarea name="craftsmanship" rows={3} defaultValue={product?.craftsmanship ?? ""} className={textareaCls} /></Field>
              <Field label="Care instructions"><textarea name="careInstructions" rows={3} defaultValue={product?.careInstructions ?? ""} className={textareaCls} /></Field>
            </div>
          </Panel>

          <Panel title="Search engine listing">
            <div className="grid gap-4">
              <Field label="SEO title" hint="Up to ~60 characters."><input name="seoTitle" maxLength={160} defaultValue={product?.seoTitle ?? ""} className={inputCls} /></Field>
              <Field label="Meta description" hint="Up to ~155 characters."><textarea name="seoDescription" maxLength={320} rows={2} defaultValue={product?.seoDescription ?? ""} className={textareaCls} /></Field>
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Status">
            <Field label="Visibility">
              <select name="status" defaultValue={product?.status ?? "DRAFT"} className={inputCls}><option value="DRAFT">Draft (hidden)</option><option value="ACTIVE">Active (published)</option><option value="ARCHIVED">Archived</option></select>
            </Field>
            <div className="mt-4 space-y-2 text-sm">
              {([["featured", "Featured"], ["bestSeller", "Best seller"], ["newArrival", "New arrival"], ["allowCustomSize", "Offer custom sizes"]] as const).map(([k, l]) => (
                <label key={k} className="flex items-center gap-2"><input type="checkbox" name={k} defaultChecked={product?.[k]} />{l}</label>
              ))}
            </div>
          </Panel>
          <Panel title="Categories">
            <div className="max-h-72 space-y-1.5 overflow-y-auto text-sm">
              {sorted.map((c) => (
                <label key={c.id} className={`flex items-center gap-2 ${c.parentId ? "pl-5" : ""}`}><input type="checkbox" name="categories[]" value={c.id} defaultChecked={selectedCats.has(c.id)} />{c.name}</label>
              ))}
            </div>
          </Panel>
          <Panel title="Tags & shipping">
            <Field label="Tags" hint="Comma separated."><input name="tags" defaultValue={product?.tags.map((t) => t.name).join(", ")} className={inputCls} /></Field>
            <Field label="Shipping profile" className="mt-4">
              <select name="shippingProfileId" defaultValue={product?.shippingProfileId ?? profiles.find((p) => p.isDefault)?.id ?? ""} className={inputCls}>
                <option value="">Default</option>
                {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
          </Panel>
        </div>
      </div>
    </ActionForm>
  );
}
