import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/currency";
import { formatAmount } from "@/lib/money";
import { countryName } from "@/lib/countries";
import { absoluteUrl, formatDate, formatDateTime } from "@/lib/utils";
import { cancelQuote, createQuote, sendQuote, updateInquiry } from "@/app/actions/admin/people";
import { ActionButton, ActionForm } from "@/components/admin/action-form";
import { Field, PageHeader, Panel, Pill, inputCls, textareaCls } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Custom request" };

export default async function RequestPage(props: PageProps<"/admin/custom-requests/[id]">) {
  const { id } = await props.params;
  const [r, settings] = await Promise.all([
    db.customRugInquiry.findUnique({ where: { id }, include: { quotes: { orderBy: { createdAt: "desc" }, include: { order: { select: { id: true, number: true, paymentStatus: true } } } }, user: { select: { id: true } } } }),
    getStoreSettings(),
  ]);
  if (!r) notFound();
  const details: [string, string | null][] = [
    ["Email", r.email], ["Phone", r.phone], ["Country", countryName(r.country)], ["Size", r.preferredSize], ["Shape", r.preferredShape],
    ["Material", r.preferredMaterial], ["Colours", r.colorPreferences], ["Room", r.roomType], ["Budget", r.budgetRange], ["Needed by", r.requiredBy ? formatDate(r.requiredBy) : null],
  ];
  return (
    <div className="space-y-6">
      <Link href="/admin/custom-requests" className="text-sm text-muted-foreground hover:underline">← Custom requests</Link>
      <PageHeader title={`${r.number} · ${r.fullName}`} description={`Received ${formatDateTime(r.createdAt)}`} actions={<Pill tone="info">{r.status.toLowerCase()}</Pill>} />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title="Request">
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {details.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className="text-right">{v}</dd></div>)}
            </dl>
            <h3 className="mt-5 mb-1 text-xs font-medium text-muted-foreground">Design description</h3>
            <p className="text-sm whitespace-pre-wrap">{r.designDescription}</p>
            {r.notes && <><h3 className="mt-4 mb-1 text-xs font-medium text-muted-foreground">Additional notes</h3><p className="text-sm whitespace-pre-wrap">{r.notes}</p></>}
            {r.referenceImages.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {r.referenceImages.map((src) => (
                  <a key={src} href={src} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded border border-border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="Customer reference" className="size-full object-cover" />
                  </a>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Quotes">
            {r.quotes.length > 0 && (
              <ul className="mb-6 space-y-3">
                {r.quotes.map((q) => (
                  <li key={q.id} className="rounded-md border border-border p-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p><span className="font-medium">{q.number}</span> · {q.title}</p>
                      <Pill tone={q.status === "PAID" ? "good" : q.status === "SENT" ? "info" : q.status === "CANCELLED" || q.status === "EXPIRED" ? "neutral" : "warn"}>{q.status.toLowerCase()}</Pill>
                    </div>
                    <p className="mt-1 text-muted-foreground">{formatAmount(q.price, settings.baseCurrency)} + {formatAmount(q.shippingCost, settings.baseCurrency)} shipping · {q.productionDays} production days · valid until {formatDate(q.expiresAt)}</p>
                    {q.order && <p className="mt-1">Order <Link href={`/admin/orders/${q.order.id}`} className="underline">{q.order.number}</Link> ({q.order.paymentStatus.toLowerCase()})</p>}
                    {["DRAFT", "SENT"].includes(q.status) && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <ActionButton action={sendQuote.bind(null, q.id)} variant="default">{q.status === "DRAFT" ? "Send to customer" : "Resend email"}</ActionButton>
                        <ActionButton action={cancelQuote.bind(null, q.id)} variant="ghost" confirmMessage="Cancel this quote?">Cancel quote</ActionButton>
                        {q.status === "SENT" && <code className="truncate text-xs text-muted-foreground">{absoluteUrl(`/quote/${q.token}`)}</code>}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {r.status !== "CONVERTED" && (
              <ActionForm action={createQuote} submitLabel="Create quote" resetOnSuccess>
                <input type="hidden" name="inquiryId" value={r.id} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Title" className="sm:col-span-2"><input name="title" required className={inputCls} placeholder="Custom hand-tufted rug, 6 × 9 ft" /></Field>
                  <Field label="What's included" className="sm:col-span-2"><textarea name="description" required rows={4} className={textareaCls} placeholder="Design, size, materials, colours, backing, revisions…" /></Field>
                  <Field label={`Rug price (${settings.baseCurrency})`}><input name="price" required inputMode="decimal" className={inputCls} /></Field>
                  <Field label={`Shipping (${settings.baseCurrency})`} hint="To the customer's country; duties are paid by the buyer unless stated."><input name="shippingCost" required inputMode="decimal" defaultValue="0" className={inputCls} /></Field>
                  <Field label="Production time (business days)"><input name="productionDays" type="number" min={1} defaultValue={28} className={inputCls} /></Field>
                  <Field label="Quote valid for (days)"><input name="validDays" type="number" min={1} max={90} defaultValue={14} className={inputCls} /></Field>
                </div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="send" defaultChecked /> Email the quote to {r.email} now</label>
              </ActionForm>
            )}
          </Panel>
        </div>
        <Panel title="Status & internal notes">
          <ActionForm action={updateInquiry}>
            <input type="hidden" name="inquiryId" value={r.id} />
            <Field label="Status">
              <select name="status" defaultValue={r.status} className={inputCls}>
                {["NEW", "CONTACTED", "QUOTED", "APPROVED", "REJECTED", "CONVERTED"].map((s) => <option key={s} value={s}>{s.toLowerCase()}</option>)}
              </select>
            </Field>
            <Field label="Internal notes"><textarea name="internalNotes" rows={8} defaultValue={r.internalNotes ?? ""} className={textareaCls} /></Field>
          </ActionForm>
          <p className="mt-4 text-sm"><a href={`mailto:${r.email}?subject=${encodeURIComponent(`Your custom rug request ${r.number}`)}`} className="underline">Email the customer</a></p>
        </Panel>
      </div>
    </div>
  );
}
