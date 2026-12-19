import type { Metadata } from "next";
import { ArrowDown, ArrowUp } from "lucide-react";
import { db } from "@/lib/db";
import { deleteCategory, moveCategory, saveCategory } from "@/app/actions/admin/catalog";
import { ActionButton, ActionForm } from "@/components/admin/action-form";
import { Field, PageHeader, Panel, Pill, inputCls, textareaCls } from "@/components/admin/ui";
import { ImageUrlField } from "@/components/admin/image-url-field";

export const metadata: Metadata = { title: "Categories" };

type Cat = { id: string; name: string; slug: string; description: string | null; imageUrl: string | null; parentId: string | null; sortOrder: number; published: boolean; featured: boolean; seoTitle: string | null; seoDescription: string | null };

function CategoryFields({ c, parents }: { c?: Cat; parents: { id: string; name: string }[] }) {
  return (
    <>
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input name="name" required defaultValue={c?.name} className={inputCls} /></Field>
        <Field label="Slug" hint="Blank = generated"><input name="slug" defaultValue={c?.slug} className={inputCls} /></Field>
        <Field label="Parent">
          <select name="parentId" defaultValue={c?.parentId ?? ""} className={inputCls}>
            <option value="">— Top level —</option>
            {parents.filter((p) => p.id !== c?.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Sort order"><input name="sortOrder" type="number" min={0} defaultValue={c?.sortOrder ?? 0} className={inputCls} /></Field>
        <Field label="Description" className="sm:col-span-2"><textarea name="description" rows={2} defaultValue={c?.description ?? ""} className={textareaCls} /></Field>
        <ImageUrlField name="imageUrl" kind="category" defaultValue={c?.imageUrl} label="Category image" className="sm:col-span-2" />
        <Field label="SEO title"><input name="seoTitle" defaultValue={c?.seoTitle ?? ""} className={inputCls} /></Field>
        <Field label="Meta description"><input name="seoDescription" defaultValue={c?.seoDescription ?? ""} className={inputCls} /></Field>
      </div>
      <div className="flex gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="published" defaultChecked={c?.published ?? true} /> Published</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="featured" defaultChecked={c?.featured} /> Featured on homepage</label>
      </div>
    </>
  );
}

export default async function CategoriesPage() {
  const cats = await db.category.findMany({
    where: { deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: true } } },
  });
  const top = cats.filter((c) => !c.parentId);
  const childrenOf = (id: string) => cats.filter((c) => c.parentId === id);
  const parents = top.map((c) => ({ id: c.id, name: c.name }));

  const Row = ({ c, depth }: { c: (typeof cats)[number]; depth: number }) => (
    <li>
      <details className="rounded-md border border-border bg-card">
        <summary className="flex cursor-pointer items-center justify-between gap-2 px-4 py-3 text-sm" style={{ paddingLeft: 16 + depth * 20 }}>
          <span><span className="font-medium">{c.name}</span> <span className="text-muted-foreground">/{c.slug} · {c._count.products} products</span></span>
          <span className="flex items-center gap-2">
            {!c.published && <Pill tone="warn">hidden</Pill>}
            {c.featured && <Pill tone="info">featured</Pill>}
          </span>
        </summary>
        <div className="border-t border-border p-4">
          <ActionForm
            action={saveCategory}
            footer={<>
              <ActionButton action={moveCategory.bind(null, c.id, -1)} variant="ghost"><ArrowUp className="size-3.5" />Up</ActionButton>
              <ActionButton action={moveCategory.bind(null, c.id, 1)} variant="ghost"><ArrowDown className="size-3.5" />Down</ActionButton>
              <ActionButton action={deleteCategory.bind(null, c.id)} variant="destructive" confirmMessage={`Delete “${c.name}”? Products stay but are removed from it.`}>Delete</ActionButton>
            </>}
          >
            <CategoryFields c={c} parents={parents} />
          </ActionForm>
        </div>
      </details>
      {childrenOf(c.id).length > 0 && <ul className="mt-2 space-y-2">{childrenOf(c.id).map((ch) => <Row key={ch.id} c={ch} depth={depth + 1} />)}</ul>}
    </li>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Categories" description="Collections shown in navigation, filters and collection pages." />
      <Panel title="New category">
        <ActionForm action={saveCategory} submitLabel="Create category" resetOnSuccess><CategoryFields parents={parents} /></ActionForm>
      </Panel>
      <ul className="space-y-2">{top.map((c) => <Row key={c.id} c={c} depth={0} />)}</ul>
    </div>
  );
}
