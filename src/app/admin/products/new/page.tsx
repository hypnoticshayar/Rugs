import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/currency";
import { NewProductForm } from "@/components/admin/new-product-form";

export const metadata: Metadata = { title: "Add a rug" };

export default async function NewProductPage() {
  const [categories, profiles, settings] = await Promise.all([
    db.category.findMany({ where: { deletedAt: null }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, parentId: true } }),
    db.shippingProfile.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, isDefault: true } }),
    getStoreSettings(),
  ]);
  return (
    <div>
      <Link href="/admin/products" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All products
      </Link>
      <div className="mt-3 mb-8">
        <h1 className="font-sans text-3xl font-semibold tracking-tight">Add a new rug</h1>
        <p className="mt-1 text-sm text-muted-foreground">Fill in the steps below. You can save a draft at any time and come back later.</p>
      </div>
      <NewProductForm categories={categories} profiles={profiles} baseCurrency={settings.baseCurrency} />
    </div>
  );
}
