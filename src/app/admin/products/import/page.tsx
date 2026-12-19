import type { Metadata } from "next";
import Link from "next/link";
import { importEtsyCsv } from "@/app/actions/admin/products";
import { ActionForm } from "@/components/admin/action-form";
import { PageHeader, Panel } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Import from Etsy" };

export default function ImportPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <Link href="/admin/products" className="text-sm text-muted-foreground hover:underline">← Products</Link>
      <PageHeader title="Import from Etsy" description="Bring your existing Etsy listings in as draft products, with their real photos." />
      <Panel>
        <ol className="mb-6 list-decimal space-y-1.5 pl-5 text-sm">
          <li>On Etsy open <strong>Shop Manager → Settings → Options → Download Data</strong> and download the listings CSV.</li>
          <li>Upload it below. Each listing becomes a <strong>draft</strong> product using its title, description, price, quantity, tags, materials and photos.</li>
          <li>Review each draft: add rug details, set sizes/prices for variations (Etsy’s CSV doesn’t include per-variation prices), then publish.</li>
        </ol>
        <p className="mb-4 text-xs text-muted-foreground">Prices in another currency are converted to the store base currency with the rates in Settings. Photos stay hosted on Etsy’s image CDN; re-upload them to your own storage if you close the Etsy shop. Listings whose title already exists are skipped.</p>
        <ActionForm action={importEtsyCsv} submitLabel="Import listings">
          <input type="file" name="file" accept=".csv,text/csv" required aria-label="Etsy listings CSV" className="text-sm" />
        </ActionForm>
      </Panel>
    </div>
  );
}
