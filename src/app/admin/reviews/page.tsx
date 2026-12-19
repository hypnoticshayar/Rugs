import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { formatDate } from "@/lib/utils";
import { moderateReview, replyToReview } from "@/app/actions/admin/people";
import { ActionButton, ActionForm } from "@/components/admin/action-form";
import { PageHeader, Pagination, Pill, hrefWith, textareaCls } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Reviews" };
const PER_PAGE = 20;

export default async function ReviewsPage(props: PageProps<"/admin/reviews">) {
  const sp = await props.searchParams;
  const tab = ["PENDING", "APPROVED", "HIDDEN", "flagged"].includes(String(sp.tab)) ? String(sp.tab) : "PENDING";
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.ProductReviewWhereInput = tab === "flagged" ? { flagged: true } : { status: tab as "PENDING" | "APPROVED" | "HIDDEN" };
  const [reviews, total, counts] = await Promise.all([
    db.productReview.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE, include: { product: { select: { id: true, title: true } } } }),
    db.productReview.count({ where }),
    db.productReview.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  return (
    <div>
      <PageHeader title="Reviews" description="Only customers with a paid order can review, once per purchased item. Ratings update when reviews are published or hidden." />
      <div className="mb-4 flex gap-1 text-sm">
        {[["PENDING", `Pending (${count("PENDING")})`], ["APPROVED", `Published (${count("APPROVED")})`], ["HIDDEN", `Hidden (${count("HIDDEN")})`], ["flagged", "Flagged"]].map(([k, l]) => (
          <Link key={k} href={hrefWith("/admin/reviews", {}, { tab: k })} className={`rounded-md px-3 py-1.5 ${tab === k ? "bg-foreground text-background" : "hover:bg-muted"}`}>{l}</Link>
        ))}
      </div>
      {reviews.length === 0 ? <p className="rounded-lg border border-border bg-card p-10 text-center text-sm text-muted-foreground">No reviews here.</p> : (
        <ul className="space-y-3">
          {reviews.map((r) => (
            <li key={r.id} className="rounded-lg border border-border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm"><span className="text-brand" aria-label={`${r.rating} out of 5`}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span> <span className="font-medium">{r.title}</span></p>
                  <p className="text-xs text-muted-foreground">{r.authorName} on <Link href={`/admin/products/${r.product.id}`} className="underline">{r.product.title}</Link> · {formatDate(r.createdAt)} {r.verifiedPurchase && "· verified purchase"}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {r.flagged && <Pill tone="bad">Flagged</Pill>}
                  {r.status !== "APPROVED" && <ActionButton action={moderateReview.bind(null, r.id, "APPROVED")} variant="default">Publish</ActionButton>}
                  {r.status !== "HIDDEN" && <ActionButton action={moderateReview.bind(null, r.id, "HIDDEN")}>Hide</ActionButton>}
                  <ActionButton action={moderateReview.bind(null, r.id, r.flagged ? "unflag" : "flag")} variant="ghost">{r.flagged ? "Unflag" : "Flag"}</ActionButton>
                </div>
              </div>
              <p className="mt-3 text-sm whitespace-pre-wrap">{r.body}</p>
              <details className="mt-3">
                <summary className="cursor-pointer text-xs text-muted-foreground">{r.adminReply ? "Edit public reply" : "Reply publicly"}</summary>
                <ActionForm action={replyToReview} submitLabel="Save reply" className="mt-2">
                  <input type="hidden" name="reviewId" value={r.id} />
                  <textarea name="reply" rows={2} defaultValue={r.adminReply ?? ""} aria-label="Reply" className={`${textareaCls} w-full`} maxLength={2000} />
                </ActionForm>
              </details>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} pageCount={Math.ceil(total / PER_PAGE)} href={(n) => hrefWith("/admin/reviews", sp, { page: n })} />
    </div>
  );
}
