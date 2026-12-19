import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/currency";
import { deleteProduct, duplicateProduct } from "@/app/actions/admin/products";
import { ProductForm } from "@/components/admin/product-form";
import { ImageManager } from "@/components/admin/image-manager";
import { VariantEditor } from "@/components/admin/variant-editor";
import { ActionButton } from "@/components/admin/action-form";
import { PageHeader, Panel, Pill } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage(props: PageProps<"/admin/products/[id]">) {
  const { id } = await props.params;
  const [product, categories, profiles, settings] = await Promise.all([
    db.product.findFirst({
      where: { id, deletedAt: null },
      include: {
        images: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
        variants: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { inventory: true } },
        categories: true,
        tags: true,
      },
    }),
    db.category.findMany({ where: { deletedAt: null }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, parentId: true } }),
    db.shippingProfile.findMany({ orderBy: { name: "asc" } }),
    getStoreSettings(),
  ]);
  if (!product) notFound();

  return (
    <div className="space-y-6">
      <Link href="/admin/products" className="text-sm text-muted-foreground hover:underline">← Products</Link>
      <PageHeader
        title={product.title}
        description={`${product.salesCount} sold · rating ${Number(product.ratingAvg).toFixed(1)} (${product.ratingCount})`}
        actions={<>
          <Pill tone={product.status === "ACTIVE" ? "good" : "warn"}>{product.status.toLowerCase()}</Pill>
          {product.status === "ACTIVE" && <Link href={`/products/${product.slug}`} target="_blank" className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted">View in store</Link>}
          <ActionButton action={duplicateProduct.bind(null, product.id)}>Duplicate</ActionButton>
          <ActionButton action={deleteProduct.bind(null, product.id)} variant="destructive" confirmMessage="Delete this product? It will be hidden from the store; order history is kept." redirectTo="/admin/products">Delete</ActionButton>
        </>}
      />
      <Panel title="Photos"><ImageManager productId={product.id} images={product.images} /></Panel>
      <Panel title="Sizes, prices & inventory"><VariantEditor productId={product.id} variants={product.variants} baseCurrency={settings.baseCurrency} /></Panel>
      <ProductForm product={product} categories={categories} profiles={profiles} baseCurrency={settings.baseCurrency} />
    </div>
  );
}
