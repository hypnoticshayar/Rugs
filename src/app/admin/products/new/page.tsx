import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/currency";
import { ProductForm } from "@/components/admin/product-form";
import { PageHeader } from "@/components/admin/ui";

export const metadata: Metadata = { title: "New product" };

export default async function NewProductPage() {
  const [categories, profiles, settings] = await Promise.all([
    db.category.findMany({ where: { deletedAt: null }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, parentId: true } }),
    db.shippingProfile.findMany({ orderBy: { name: "asc" } }),
    getStoreSettings(),
  ]);
  return (
    <div>
      <Link href="/admin/products" className="text-sm text-muted-foreground hover:underline">← Products</Link>
      <PageHeader title="New product" description="Add the details and photos. You can add more sizes after creating the product." />
      <ProductForm categories={categories} profiles={profiles} baseCurrency={settings.baseCurrency} />
    </div>
  );
}
