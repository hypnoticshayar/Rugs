import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { toUtcInput } from "@/lib/admin-form";
import { deleteCampaign, saveCampaign } from "@/app/actions/admin/marketing";
import { ActionButton, ActionForm } from "@/components/admin/action-form";
import { Field, PageHeader, Panel, inputCls, textareaCls } from "@/components/admin/ui";
import { ImageUrlField } from "@/components/admin/image-url-field";

export const metadata: Metadata = { title: "Campaign" };

export default async function CampaignPage(props: PageProps<"/admin/campaigns/[id]">) {
  const { id } = await props.params;
  const c = id === "new" ? null : await db.saleCampaign.findUnique({ where: { id }, include: { discounts: { where: { deletedAt: null } } } });
  if (id !== "new" && !c) notFound();
  return (
    <div className="space-y-6">
      <Link href="/admin/campaigns" className="text-sm text-muted-foreground hover:underline">← Campaigns</Link>
      <PageHeader title={c ? c.name : "New campaign"} actions={c && <ActionButton action={deleteCampaign.bind(null, c.id)} variant="destructive" confirmMessage="Delete this campaign? Its discounts will be deactivated." redirectTo="/admin/campaigns">Delete</ActionButton>} />
      <Panel>
        <ActionForm action={saveCampaign}>
          {c && <input type="hidden" name="id" value={c.id} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name"><input name="name" required defaultValue={c?.name} className={inputCls} /></Field>
            <Field label="URL slug" hint="The sale page lives at /sale/slug"><input name="slug" defaultValue={c?.slug} className={inputCls} /></Field>
            <Field label="Headline"><input name="headline" defaultValue={c?.headline ?? ""} className={inputCls} /></Field>
            <Field label="Promo message (announcement bar)"><input name="promoMessage" defaultValue={c?.promoMessage ?? ""} className={inputCls} /></Field>
            <Field label="Description" className="sm:col-span-2"><textarea name="description" rows={3} defaultValue={c?.description ?? ""} className={textareaCls} /></Field>
            <ImageUrlField name="bannerImageUrl" label="Banner image" defaultValue={c?.bannerImageUrl} className="sm:col-span-2" />
            <Field label="Starts (UTC)" hint="Blank = now"><input name="startsAt" type="datetime-local" defaultValue={toUtcInput(c?.startsAt)} className={inputCls} /></Field>
            <Field label="Ends (UTC)" hint="Required for a countdown"><input name="endsAt" type="datetime-local" defaultValue={toUtcInput(c?.endsAt)} className={inputCls} /></Field>
            <Field label="Status" hint="Scheduled and active campaigns apply their discounts within the window.">
              <select name="status" defaultValue={c?.status ?? "DRAFT"} className={inputCls}><option value="DRAFT">Draft</option><option value="SCHEDULED">Scheduled</option><option value="ACTIVE">Active</option><option value="ENDED">Ended</option></select>
            </Field>
          </div>
          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="showOnHomepage" defaultChecked={c?.showOnHomepage ?? true} /> Feature on homepage</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="showCountdown" defaultChecked={c?.showCountdown ?? true} /> Show countdown to end time</label>
          </div>
        </ActionForm>
      </Panel>
      {c && (
        <Panel title="Discounts in this campaign" action={<Link href={`/admin/discounts/new?campaign=${c.id}`} className="text-xs underline">Add discount</Link>}>
          {c.discounts.length === 0 ? <p className="text-sm text-muted-foreground">No discounts yet — a campaign changes prices only through its discounts.</p> : (
            <ul className="space-y-1 text-sm">{c.discounts.map((d) => <li key={d.id}><Link href={`/admin/discounts/${d.id}`} className="hover:underline">{d.name}</Link> <span className="text-muted-foreground">· {d.valueType === "PERCENTAGE" ? `${d.value}%` : d.valueType} · {d.active ? "active" : "inactive"}</span></li>)}</ul>
          )}
        </Panel>
      )}
    </div>
  );
}
