import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/currency";
import { countryName } from "@/lib/countries";
import { deleteMethod, deleteRate, deleteZone, saveMethod, saveProfile, saveRate, saveZone } from "@/app/actions/admin/shipping";
import { ActionButton, ActionForm } from "@/components/admin/action-form";
import { Field, PageHeader, Panel, Pill, inputCls } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Shipping" };

type Zone = Awaited<ReturnType<typeof load>>["zones"][number];
type Method = Zone["methods"][number];
type Rate = Method["rates"][number];
type Profile = { id: string; name: string; description: string | null; isDefault: boolean };

async function load() {
  const [zones, profiles] = await Promise.all([
    db.shippingZone.findMany({ orderBy: { sortOrder: "asc" }, include: { methods: { orderBy: { sortOrder: "asc" }, include: { rates: { include: { profile: true } } } } } }),
    db.shippingProfile.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { products: true } } } }),
  ]);
  return { zones, profiles };
}

function ZoneFields({ z }: { z?: Zone }) {
  return (
    <>
      {z && <input type="hidden" name="id" value={z.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Zone name"><input name="name" required defaultValue={z?.name} className={inputCls} /></Field>
        <Field label="Countries (ISO codes)" hint="Comma separated, e.g. US, CA. Use * for rest of world." className="sm:col-span-2"><input name="countries" required defaultValue={z?.countries.join(", ")} className={inputCls} /></Field>
        <Field label="Tax rate %" hint="0 if you don't collect tax for this zone."><input name="taxRate" inputMode="decimal" defaultValue={z?.taxRate.toString() ?? "0"} className={inputCls} /></Field>
        <Field label="Tax label"><input name="taxLabel" defaultValue={z?.taxLabel ?? ""} placeholder="GST, VAT…" className={inputCls} /></Field>
        <Field label="Sort order" hint="Lower is matched first"><input name="sortOrder" type="number" min={0} defaultValue={z?.sortOrder ?? 0} className={inputCls} /></Field>
        <Field label="Import duties">
          <select name="dutiesPolicy" defaultValue={z?.dutiesPolicy ?? "BUYER_PAYS"} className={inputCls}>
            <option value="BUYER_PAYS">Paid by buyer on delivery (DAP)</option>
            <option value="INCLUDED">Included in price (DDP — only if your carrier supports it)</option>
            <option value="NOT_APPLICABLE">Not applicable (domestic)</option>
          </select>
        </Field>
        <Field label="Duties note shown at checkout" className="sm:col-span-2"><input name="dutiesNote" defaultValue={z?.dutiesNote ?? ""} className={inputCls} /></Field>
      </div>
      <div className="flex gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={z?.active ?? true} /> Active</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="taxInclusive" defaultChecked={z?.taxInclusive} /> Prices include tax</label>
      </div>
    </>
  );
}

function MethodFields({ zoneId, m, currency }: { zoneId: string; m?: Method; currency: string }) {
  return (
    <>
      <input type="hidden" name="zoneId" value={zoneId} />
      {m && <input type="hidden" name="id" value={m.id} />}
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Method name"><input name="name" required defaultValue={m?.name} className={inputCls} /></Field>
        <Field label="Carrier"><input name="carrier" defaultValue={m?.carrier ?? ""} className={inputCls} /></Field>
        <Field label="Transit days min"><input name="minTransitDays" type="number" min={0} required defaultValue={m?.minTransitDays ?? 5} className={inputCls} /></Field>
        <Field label="Transit days max"><input name="maxTransitDays" type="number" min={0} required defaultValue={m?.maxTransitDays ?? 10} className={inputCls} /></Field>
        <Field label={`Free over (${currency} subtotal)`}><input name="freeShippingThreshold" inputMode="decimal" defaultValue={m?.freeShippingThreshold?.toString() ?? ""} className={inputCls} /></Field>
        <Field label="Description" className="sm:col-span-2"><input name="description" defaultValue={m?.description ?? ""} className={inputCls} /></Field>
        <Field label="Sort"><input name="sortOrder" type="number" min={0} defaultValue={m?.sortOrder ?? 0} className={inputCls} /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={m?.active ?? true} /> Active</label>
    </>
  );
}

function RateFields({ methodId, r, profiles, currency }: { methodId: string; r?: Rate; profiles: Profile[]; currency: string }) {
  return (
    <>
      <input type="hidden" name="methodId" value={methodId} />
      {r && <input type="hidden" name="id" value={r.id} />}
      <div className="grid gap-3 sm:grid-cols-6">
        <Field label="Profile">
          <select name="profileId" defaultValue={r?.profileId ?? ""} className={inputCls}><option value="">Any (fallback)</option>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </Field>
        <Field label="Type">
          <select name="rateType" defaultValue={r?.rateType ?? "FLAT"} className={inputCls}><option value="FLAT">Flat</option><option value="WEIGHT_BASED">Weight based</option></select>
        </Field>
        <Field label={`Base (${currency})`}><input name="baseRate" inputMode="decimal" required defaultValue={r?.baseRate.toString() ?? "0"} className={inputCls} /></Field>
        <Field label="Per kg"><input name="perKgRate" inputMode="decimal" defaultValue={r?.perKgRate.toString() ?? "0"} className={inputCls} /></Field>
        <Field label="Each extra item"><input name="perItemRate" inputMode="decimal" defaultValue={r?.perItemRate.toString() ?? "0"} className={inputCls} /></Field>
        <Field label="Max kg"><input name="maxWeightKg" inputMode="decimal" defaultValue={r?.maxWeightKg?.toString() ?? ""} className={inputCls} /></Field>
      </div>
    </>
  );
}

export default async function ShippingPage() {
  const [{ zones, profiles }, settings] = await Promise.all([load(), getStoreSettings()]);
  const cur = settings.baseCurrency;
  return (
    <div className="space-y-6">
      <PageHeader title="Shipping & tax" description={`Rates are in ${cur}. Customers see the methods of the first active zone that lists their country (or the * zone). Delivery estimates = production time + transit days.`} />

      <Panel title="Shipping profiles" action={<span className="text-xs text-muted-foreground">Group products with similar shipping costs (e.g. oversized rugs).</span>}>
        <ul className="space-y-3">
          {profiles.map((p) => (
            <li key={p.id}>
              <ActionForm action={saveProfile} submitLabel="Save" submitVariant="outline" className="flex flex-wrap items-end gap-3 space-y-0 [&>div]:contents">
                <input type="hidden" name="id" value={p.id} />
                <Field label="Name"><input name="name" defaultValue={p.name} className={inputCls} /></Field>
                <Field label={`Description · ${p._count.products} products`}><input name="description" defaultValue={p.description ?? ""} className={`${inputCls} w-72`} /></Field>
                <label className="flex h-9 items-center gap-2 text-sm"><input type="checkbox" name="isDefault" defaultChecked={p.isDefault} /> Default</label>
              </ActionForm>
            </li>
          ))}
          <li>
            <ActionForm action={saveProfile} submitLabel="Add profile" resetOnSuccess submitVariant="outline" className="flex flex-wrap items-end gap-3 space-y-0 [&>div]:contents">
              <Field label="New profile"><input name="name" required className={inputCls} /></Field>
              <Field label="Description"><input name="description" className={`${inputCls} w-72`} /></Field>
            </ActionForm>
          </li>
        </ul>
      </Panel>

      {zones.map((z) => (
        <Panel
          key={z.id}
          title={`${z.name}${z.active ? "" : " (inactive)"}`}
          action={<span className="text-xs text-muted-foreground">{z.countries.map((c) => (c === "*" ? "Rest of world" : countryName(c))).slice(0, 6).join(", ")}{z.countries.length > 6 && ` +${z.countries.length - 6}`}</span>}
        >
          <details>
            <summary className="mb-3 cursor-pointer text-sm font-medium">Zone settings · tax {z.taxRate.toString()}%{z.taxInclusive && " incl."} · duties {z.dutiesPolicy.replace(/_/g, " ").toLowerCase()}</summary>
            <ActionForm action={saveZone} footer={<ActionButton action={deleteZone.bind(null, z.id)} variant="destructive" confirmMessage="Delete this zone and all its methods?">Delete zone</ActionButton>}><ZoneFields z={z} /></ActionForm>
          </details>
          <div className="mt-4 space-y-3">
            {z.methods.map((m) => (
              <div key={m.id} className="rounded-md border border-border p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <p className="font-medium">{m.name} <span className="font-normal text-muted-foreground">· {m.minTransitDays}–{m.maxTransitDays} days{m.freeShippingThreshold && ` · free over ${cur} ${m.freeShippingThreshold}`}</span></p>
                  {!m.active && <Pill>inactive</Pill>}
                </div>
                <details className="mb-3">
                  <summary className="cursor-pointer text-xs text-muted-foreground">Edit method</summary>
                  <ActionForm action={saveMethod} className="mt-3" footer={<ActionButton action={deleteMethod.bind(null, m.id)} variant="destructive" confirmMessage="Delete this method?">Delete</ActionButton>}><MethodFields zoneId={z.id} m={m} currency={cur} /></ActionForm>
                </details>
                <div className="space-y-2">
                  {m.rates.length === 0 && <p className="text-xs text-destructive">No rates — this method is hidden at checkout until you add one.</p>}
                  {m.rates.map((r) => (
                    <ActionForm key={r.id} action={saveRate} submitLabel="Save rate" submitVariant="outline" className="rounded bg-muted/30 p-3" footer={<ActionButton action={deleteRate.bind(null, r.id)} variant="ghost" confirmMessage="Delete this rate?">Delete</ActionButton>}>
                      <RateFields methodId={m.id} r={r} profiles={profiles} currency={cur} />
                    </ActionForm>
                  ))}
                  <details>
                    <summary className="cursor-pointer text-xs">+ Add rate</summary>
                    <ActionForm action={saveRate} submitLabel="Add rate" className="mt-2 rounded bg-muted/30 p-3"><RateFields methodId={m.id} profiles={profiles} currency={cur} /></ActionForm>
                  </details>
                </div>
              </div>
            ))}
            <details className="rounded-md border border-dashed border-border p-4">
              <summary className="cursor-pointer text-sm">+ Add shipping method</summary>
              <ActionForm action={saveMethod} submitLabel="Add method" className="mt-3" resetOnSuccess><MethodFields zoneId={z.id} currency={cur} /></ActionForm>
            </details>
          </div>
        </Panel>
      ))}

      <Panel title="New zone">
        <ActionForm action={saveZone} submitLabel="Create zone" resetOnSuccess><ZoneFields /></ActionForm>
      </Panel>
    </div>
  );
}
