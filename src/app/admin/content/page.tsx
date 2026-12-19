import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/currency";
import { toUtcInput } from "@/lib/admin-form";
import { HOMEPAGE_TOGGLES } from "@/lib/admin-content";
import { deleteBanner, deleteFaq, deleteTestimonial, saveBanner, saveFaq, saveHomepage, savePage, saveTestimonial } from "@/app/actions/admin/content";
import { ActionButton, ActionForm } from "@/components/admin/action-form";
import { Field, PageHeader, Panel, inputCls, textareaCls } from "@/components/admin/ui";
import { ImageUrlField } from "@/components/admin/image-url-field";

export const metadata: Metadata = { title: "Content" };

const TABS = [["homepage", "Homepage & footer"], ["banners", "Banners"], ["pages", "Pages"], ["faq", "FAQ"], ["testimonials", "Testimonials"]] as const;

type BannerRow = Awaited<ReturnType<typeof db.banner.findMany>>[number];

function BannerFields({ b }: { b?: BannerRow }) {
  return (
    <>
      {b && <input type="hidden" name="id" value={b.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Placement">
          <select name="placement" defaultValue={b?.placement ?? "ANNOUNCEMENT"} className={inputCls}><option value="ANNOUNCEMENT">Announcement bar</option><option value="HERO">Homepage hero</option><option value="PROMO">Promo strip</option></select>
        </Field>
        <Field label="Title" className="sm:col-span-2"><input name="title" required defaultValue={b?.title} className={inputCls} /></Field>
        <Field label="Subtitle" className="sm:col-span-3"><input name="subtitle" defaultValue={b?.subtitle ?? ""} className={inputCls} /></Field>
        <ImageUrlField name="imageUrl" label="Image (hero / promo)" defaultValue={b?.imageUrl} className="sm:col-span-3" />
        <Field label="Button label"><input name="ctaLabel" defaultValue={b?.ctaLabel ?? ""} className={inputCls} /></Field>
        <Field label="Button link"><input name="ctaHref" defaultValue={b?.ctaHref ?? ""} placeholder="/shop" className={inputCls} /></Field>
        <Field label="Sort order"><input name="sortOrder" type="number" min={0} defaultValue={b?.sortOrder ?? 0} className={inputCls} /></Field>
        <Field label="Starts (UTC)"><input name="startsAt" type="datetime-local" defaultValue={toUtcInput(b?.startsAt)} className={inputCls} /></Field>
        <Field label="Ends (UTC)"><input name="endsAt" type="datetime-local" defaultValue={toUtcInput(b?.endsAt)} className={inputCls} /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={b?.active ?? true} /> Active</label>
    </>
  );
}

export default async function ContentPage(props: PageProps<"/admin/content">) {
  const sp = await props.searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? String(sp.tab) : "homepage";
  let body: React.ReactNode = null;

  if (tab === "homepage") {
    const s = await getStoreSettings();
    const home = (s.homepage ?? {}) as Record<string, unknown>;
    const social = (s.social ?? {}) as Record<string, string>;
    const footer = (s.footer ?? {}) as { tagline?: string };
    body = (
      <Panel>
        <ActionForm action={saveHomepage}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Hero title"><input name="heroTitle" defaultValue={String(home.heroTitle ?? "")} className={inputCls} /></Field>
            <Field label="Hero subtitle"><input name="heroSubtitle" defaultValue={String(home.heroSubtitle ?? "")} className={inputCls} /></Field>
            <Field label="Heritage title"><input name="heritageTitle" defaultValue={String(home.heritageTitle ?? "")} className={inputCls} /></Field>
            <Field label="Footer tagline"><input name="footerTagline" defaultValue={footer.tagline ?? ""} className={inputCls} /></Field>
            <Field label="Heritage story" className="sm:col-span-2"><textarea name="heritageBody" rows={4} defaultValue={String(home.heritageBody ?? "")} className={textareaCls} /></Field>
            {(["instagram", "etsy", "pinterest", "facebook"] as const).map((k) => (
              <Field key={k} label={`${k[0].toUpperCase()}${k.slice(1)} URL`}><input name={k} type="url" defaultValue={social[k] ?? ""} className={inputCls} /></Field>
            ))}
          </div>
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-muted-foreground">Homepage sections</legend>
            <div className="grid gap-2 text-sm sm:grid-cols-3">
              {HOMEPAGE_TOGGLES.map(([k, l]) => <label key={k} className="flex items-center gap-2"><input type="checkbox" name={k} defaultChecked={home[k] !== false} />{l}</label>)}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Sections with no real content (e.g. reviews before any are approved) stay hidden automatically.</p>
          </fieldset>
        </ActionForm>
      </Panel>
    );
  } else if (tab === "banners") {
    const banners = await db.banner.findMany({ orderBy: [{ placement: "asc" }, { sortOrder: "asc" }] });
    body = (
      <div className="space-y-4">
        {banners.map((b) => (
          <Panel key={b.id} title={`${b.placement.toLowerCase()} · ${b.title}${b.active ? "" : " (inactive)"}`}>
            <ActionForm action={saveBanner} footer={<ActionButton action={deleteBanner.bind(null, b.id)} variant="destructive" confirmMessage="Delete this banner?">Delete</ActionButton>}><BannerFields b={b} /></ActionForm>
          </Panel>
        ))}
        <Panel title="New banner"><ActionForm action={saveBanner} submitLabel="Create banner" resetOnSuccess><BannerFields /></ActionForm></Panel>
      </div>
    );
  } else if (tab === "pages") {
    const pages = await db.pageContent.findMany({ orderBy: { title: "asc" } });
    const edit = pages.find((p) => p.id === sp.page) ?? null;
    body = edit ? (
      <Panel title={`Edit “${edit.title}” · /${edit.slug}`} action={<Link href="/admin/content?tab=pages" className="text-xs underline">All pages</Link>}>
        <ActionForm action={savePage}>
          <input type="hidden" name="id" value={edit.id} />
          <Field label="Title"><input name="title" required defaultValue={edit.title} className={inputCls} /></Field>
          <Field label="Body (Markdown)" hint="Supports headings (##), lists, links and tables."><textarea name="body" rows={22} defaultValue={edit.body} className={`${textareaCls} font-mono text-xs`} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="SEO title"><input name="seoTitle" defaultValue={edit.seoTitle ?? ""} className={inputCls} /></Field>
            <Field label="Meta description"><input name="seoDescription" defaultValue={edit.seoDescription ?? ""} className={inputCls} /></Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={edit.published} /> Published</label>
        </ActionForm>
      </Panel>
    ) : (
      <Panel>
        <ul className="divide-y divide-border text-sm">
          {pages.map((p) => (
            <li key={p.id} className="flex items-center justify-between py-3">
              <span><Link href={`/admin/content?tab=pages&page=${p.id}`} className="font-medium hover:underline">{p.title}</Link> <span className="text-muted-foreground">/{p.slug}{!p.published && " · unpublished"}</span></span>
              <Link href={`/${p.slug}`} target="_blank" className="text-xs underline">View</Link>
            </li>
          ))}
        </ul>
      </Panel>
    );
  } else if (tab === "faq") {
    const faqs = await db.faqItem.findMany({ orderBy: [{ category: "asc" }, { sortOrder: "asc" }] });
    const faqFields = (q?: (typeof faqs)[number]) => (
      <>
        {q && <input type="hidden" name="id" value={q.id} />}
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Question" className="sm:col-span-2"><input name="question" required defaultValue={q?.question} className={inputCls} /></Field>
          <Field label="Category"><input name="category" defaultValue={q?.category ?? "General"} className={inputCls} /></Field>
          <Field label="Sort"><input name="sortOrder" type="number" min={0} defaultValue={q?.sortOrder ?? 0} className={inputCls} /></Field>
          <Field label="Answer" className="sm:col-span-4"><textarea name="answer" required rows={3} defaultValue={q?.answer} className={textareaCls} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={q?.published ?? true} /> Published</label>
      </>
    );
    body = (
      <div className="space-y-3">
        {faqs.map((q) => (
          <details key={q.id} className="rounded-lg border border-border bg-card">
            <summary className="cursor-pointer px-4 py-3 text-sm"><span className="text-muted-foreground">{q.category} ·</span> {q.question}{!q.published && " (hidden)"}</summary>
            <div className="border-t border-border p-4"><ActionForm action={saveFaq} footer={<ActionButton action={deleteFaq.bind(null, q.id)} variant="destructive" confirmMessage="Delete this question?">Delete</ActionButton>}>{faqFields(q)}</ActionForm></div>
          </details>
        ))}
        <Panel title="New question"><ActionForm action={saveFaq} submitLabel="Add question" resetOnSuccess>{faqFields()}</ActionForm></Panel>
      </div>
    );
  } else {
    const items = await db.testimonial.findMany({ orderBy: { sortOrder: "asc" } });
    const testimonialFields = (t?: (typeof items)[number]) => (
      <>
        {t && <input type="hidden" name="id" value={t.id} />}
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Customer name"><input name="author" required defaultValue={t?.author} className={inputCls} /></Field>
          <Field label="Location"><input name="location" defaultValue={t?.location ?? ""} className={inputCls} /></Field>
          <Field label="Rating"><input name="rating" type="number" min={1} max={5} defaultValue={t?.rating ?? 5} className={inputCls} /></Field>
          <Field label="Sort"><input name="sortOrder" type="number" min={0} defaultValue={t?.sortOrder ?? 0} className={inputCls} /></Field>
          <Field label="Testimonial" className="sm:col-span-4"><textarea name="body" required rows={3} defaultValue={t?.body} className={textareaCls} /></Field>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="published" defaultChecked={t?.published ?? true} /> Published</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="confirm" defaultChecked={Boolean(t)} required /> This is genuine feedback from a real customer (e.g. an Etsy review), used with permission</label>
        </div>
      </>
    );
    body = (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Testimonials appear in the homepage “Kind words” section after approved product reviews. Only add genuine customer feedback.</p>
        {items.map((t) => (
          <Panel key={t.id} title={`${t.author}${t.published ? "" : " (hidden)"}`}>
            <ActionForm action={saveTestimonial} footer={<ActionButton action={deleteTestimonial.bind(null, t.id)} variant="destructive" confirmMessage="Delete?">Delete</ActionButton>}>{testimonialFields(t)}</ActionForm>
          </Panel>
        ))}
        <Panel title="New testimonial"><ActionForm action={saveTestimonial} submitLabel="Add testimonial" resetOnSuccess>{testimonialFields()}</ActionForm></Panel>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Content" description="Edit storefront text, banners, policy pages and FAQs." />
      <div className="mb-6 flex flex-wrap gap-1 text-sm">
        {TABS.map(([k, l]) => <Link key={k} href={`/admin/content?tab=${k}`} className={`rounded-md px-3 py-1.5 ${tab === k ? "bg-foreground text-background" : "hover:bg-muted"}`}>{l}</Link>)}
      </div>
      {body}
    </div>
  );
}
