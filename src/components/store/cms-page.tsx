import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/utils";

export async function cmsMetadata(slug: string): Promise<Metadata> {
  const page = await db.pageContent.findUnique({ where: { slug } });
  if (!page) return {};
  return { title: page.seoTitle ?? page.title, description: page.seoDescription ?? undefined, alternates: { canonical: `/${slug}` } };
}

/** Renders an admin-editable Markdown page. Raw HTML in Markdown is not rendered (XSS-safe). */
export async function CmsPage({ slug, eyebrow }: { slug: string; eyebrow?: string }) {
  const page = await db.pageContent.findUnique({ where: { slug } });
  if (!page || !page.published) notFound();
  return (
    <article className="container-page max-w-3xl py-16">
      {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
      <h1 className="text-4xl sm:text-5xl">{page.title}</h1>
      <p className="mt-3 text-xs text-muted-foreground">Last updated {formatDate(page.updatedAt)}</p>
      <div className="prose-store mt-10">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{page.body}</ReactMarkdown>
      </div>
    </article>
  );
}
