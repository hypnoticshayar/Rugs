import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getStoreSettings } from "@/lib/currency";
import { formatAmount } from "@/lib/money";
import { bulkProducts } from "@/app/actions/admin/products";
import { ActionForm } from "@/components/admin/action-form";
import { PageHeader, Pagination, Pill, Table, Td, hrefWith, inputCls } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Products" };
const PER_PAGE = 30;

export default async function ProductsPage(props: PageProps<"/admin/products">) {
  const sp = await props.searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const q = str("q").trim();
  const status = ["DRAFT", "ACTIVE", "ARCHIVED"].includes(str("status")) ? (str("status") as "DRAFT" | "ACTIVE" | "ARCHIVED") : undefined;
  const category = str("category");
  const page = Math.max(1, Number(str("page")) || 1);
  const where: Prisma.ProductWhereInput = {
    deletedAt: null,
    ...(status && { status }),
    ...(category && { categories: { some: { categoryId: category } } }),
    ...(q && { OR: [{ title: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }, { variants: { some: { sku: { contains: q, mode: "insensitive" } } } }] }),
  };
  const [products, total, categories, settings] = await Promise.all([
    db.product.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: {
        images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 },
        variants: { include: { inventory: true } },
        categories: { include: { category: { select: { name: true } } } },
      },
    }),
    db.product.count({ where }),
    db.category.findMany({ where: { deletedAt: null }, orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }], select: { id: true, name: true } }),
    getStoreSettings(),
  ]);

  return (
    <div>
      <PageHeader
        title="Products"
        description={`${total} product${total === 1 ? "" : "s"}`}
        actions={<>
          <Link href="/admin/products/import" className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted">Import from Etsy</Link>
          <a href="/api/admin/export?type=products" className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted">Export CSV</a>
          <Link href="/admin/products/new" className="rounded-md bg-foreground px-4 py-2 text-sm text-background">Add product</Link>
        </>}
      />
      <form className="mb-4 flex flex-wrap gap-2" method="get">
        <input name="q" defaultValue={q} placeholder="Search title or SKU" className={`${inputCls} w-64`} aria-label="Search products" />
        <select name="status" defaultValue={status ?? ""} className={inputCls} aria-label="Status">
          <option value="">All statuses</option><option value="ACTIVE">Active</option><option value="DRAFT">Draft</option><option value="ARCHIVED">Archived</option>
        </select>
        <select name="category" defaultValue={category} className={inputCls} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button className="rounded-md bg-foreground px-4 text-sm text-background">Filter</button>
      </form>

      <ActionForm id="bulk-products" action={bulkProducts} submitLabel="Apply to selected" submitVariant="outline" className="mb-3 flex flex-wrap items-center gap-2 space-y-0 [&>div]:contents">
        <select name="op" className={inputCls} aria-label="Bulk action" defaultValue="publish">
          <option value="publish">Publish</option><option value="draft">Move to draft</option><option value="archive">Archive</option>
          <option value="feature">Mark featured</option><option value="unfeature">Remove featured</option><option value="category">Add to category…</option><option value="delete">Delete</option>
        </select>
        <select name="categoryId" className={inputCls} aria-label="Category for bulk action" defaultValue="">
          <option value="">(category)</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </ActionForm>

      <Table head={["", "Product", "Status", "Price", "Stock", "Categories", "Sales"]} empty="No products found.">
        {products.map((p) => {
          const tracked = p.variants.filter((v) => v.inventory?.trackInventory);
          const stock = tracked.reduce((s, v) => s + Math.max(0, (v.inventory?.quantity ?? 0) - (v.inventory?.reserved ?? 0)), 0);
          return (
            <tr key={p.id} className="hover:bg-muted/40">
              <Td><input type="checkbox" name="ids[]" value={p.id} form="bulk-products" aria-label={`Select ${p.title}`} /></Td>
              <Td>
                <div className="flex items-center gap-3">
                  {p.images[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.images[0].url} alt="" className="size-11 rounded object-cover" />
                  ) : <span className="size-11 rounded bg-muted" />}
                  <div>
                    <Link href={`/admin/products/${p.id}`} className="font-medium hover:underline">{p.title}</Link>
                    <p className="text-xs text-muted-foreground">{p.sku} · {p.variants.length} variant{p.variants.length === 1 ? "" : "s"}{p.featured && " · featured"}</p>
                  </div>
                </div>
              </Td>
              <Td><Pill tone={p.status === "ACTIVE" ? "good" : p.status === "DRAFT" ? "warn" : "neutral"}>{p.status.toLowerCase()}</Pill></Td>
              <Td className="whitespace-nowrap tabular-nums">{formatAmount(p.minPrice, settings.baseCurrency)}{p.maxPrice.toString() !== p.minPrice.toString() && ` – ${formatAmount(p.maxPrice, settings.baseCurrency)}`}</Td>
              <Td className="tabular-nums">{tracked.length ? <span className={stock === 0 ? "text-destructive" : ""}>{stock}</span> : <span className="text-muted-foreground">{p.availability === "MADE_TO_ORDER" ? "Made to order" : "Not tracked"}</span>}</Td>
              <Td className="max-w-[200px] text-xs text-muted-foreground">{p.categories.map((c) => c.category.name).join(", ") || "—"}</Td>
              <Td className="tabular-nums">{p.salesCount}</Td>
            </tr>
          );
        })}
      </Table>
      <Pagination page={page} pageCount={Math.ceil(total / PER_PAGE)} href={(n) => hrefWith("/admin/products", sp, { page: n })} />
    </div>
  );
}
