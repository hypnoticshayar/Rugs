import { Field } from "@/components/admin/ui";

/** Product / category selectors used by discounts and coupons. */
export function TargetPicker({
  products,
  categories,
  selectedProducts,
  selectedCategories,
}: {
  products: { id: string; title: string }[];
  categories: { id: string; name: string }[];
  selectedProducts: string[];
  selectedCategories: string[];
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Products (when scope is “Specific products”)" hint="Ctrl/Cmd-click to select several.">
        <select name="products[]" multiple size={8} defaultValue={selectedProducts} className="rounded-md border border-input bg-background p-2 text-sm">
          {products.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
      </Field>
      <Field label="Categories (when scope is “Categories”)" hint="Applies to products assigned to these categories.">
        <select name="categories[]" multiple size={8} defaultValue={selectedCategories} className="rounded-md border border-input bg-background p-2 text-sm">
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
    </div>
  );
}

export function windowLabel(startsAt: Date | null, endsAt: Date | null, now = new Date()): { label: string; tone: "good" | "warn" | "neutral" } {
  if (startsAt && startsAt > now) return { label: `Starts ${startsAt.toISOString().slice(0, 16).replace("T", " ")} UTC`, tone: "warn" };
  if (endsAt && endsAt <= now) return { label: "Ended", tone: "neutral" };
  return { label: endsAt ? `Live · ends ${endsAt.toISOString().slice(0, 10)}` : "Live", tone: "good" };
}
