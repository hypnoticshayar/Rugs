"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { f } from "@/lib/admin-form";
import { logAdmin } from "@/lib/audit";
import { nextSequence } from "@/lib/orders";
import { sendEmail } from "@/lib/email/send";
import { templates } from "@/lib/email/templates";
import { getStoreSettings } from "@/lib/currency";
import { formatAmount } from "@/lib/money";
import { absoluteUrl, formatDate } from "@/lib/utils";
import { UserFacingError } from "@/lib/action";
import { guarded, idSchema, parseForm } from "./_guard";

// ── Customers ────────────────────────────────────────────────────────────

export async function addCustomerNote(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(z.object({ userId: idSchema, body: f.str(2000).pipe(z.string().min(1, "Write a note")) }), fd);
    if (!p.ok) return p.result;
    await db.customerNote.create({ data: { userId: p.data.userId, body: p.data.body, authorId: user.id } });
    await logAdmin(user.id, "customer.note", "User", p.data.userId);
    return { ok: true, message: "Note added" };
  });
}

export async function setCustomerDisabled(userId: string, disabled: boolean) {
  return guarded(async (user) => {
    if (userId === user.id) throw new UserFacingError("You cannot disable your own account.");
    const target = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true } });
    if (target.role !== "CUSTOMER" && user.role !== "ADMIN") throw new UserFacingError("Only administrators can disable staff accounts.");
    await db.$transaction([
      db.user.update({ where: { id: userId }, data: { disabled } }),
      ...(disabled ? [db.session.deleteMany({ where: { userId } })] : []),
    ]);
    await logAdmin(user.id, disabled ? "customer.disable" : "customer.enable", "User", userId);
    return { ok: true, message: disabled ? "Account disabled and signed out" : "Account enabled" };
  });
}

// ── Reviews ──────────────────────────────────────────────────────────────

async function refreshRating(productId: string) {
  const agg = await db.productReview.aggregate({ where: { productId, status: "APPROVED" }, _avg: { rating: true }, _count: true });
  await db.product.update({ where: { id: productId }, data: { ratingAvg: (agg._avg.rating ?? 0).toFixed(2), ratingCount: agg._count } });
}

export async function moderateReview(reviewId: string, action: "APPROVED" | "HIDDEN" | "flag" | "unflag") {
  return guarded(async (user) => {
    const review =
      action === "flag" || action === "unflag"
        ? await db.productReview.update({ where: { id: reviewId }, data: { flagged: action === "flag" } })
        : await db.productReview.update({ where: { id: reviewId }, data: { status: action } });
    await refreshRating(review.productId);
    await logAdmin(user.id, `review.${action.toLowerCase()}`, "ProductReview", reviewId);
    return { ok: true, message: action === "APPROVED" ? "Review published" : action === "HIDDEN" ? "Review hidden" : action === "flag" ? "Review flagged" : "Flag removed" };
  });
}

export async function replyToReview(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(z.object({ reviewId: idSchema, reply: f.optStr(2000) }), fd);
    if (!p.ok) return p.result;
    await db.productReview.update({ where: { id: p.data.reviewId }, data: { adminReply: p.data.reply, repliedAt: p.data.reply ? new Date() : null } });
    await logAdmin(user.id, "review.reply", "ProductReview", p.data.reviewId);
    return { ok: true, message: p.data.reply ? "Reply saved" : "Reply removed" };
  });
}

// ── Custom rug requests & quotes ─────────────────────────────────────────

const inquirySchema = z.object({
  inquiryId: idSchema,
  status: z.enum(["NEW", "CONTACTED", "QUOTED", "APPROVED", "REJECTED", "CONVERTED"]),
  internalNotes: f.optStr(10_000),
});

export async function updateInquiry(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(inquirySchema, fd);
    if (!p.ok) return p.result;
    await db.customRugInquiry.update({ where: { id: p.data.inquiryId }, data: { status: p.data.status, internalNotes: p.data.internalNotes } });
    await logAdmin(user.id, "inquiry.update", "CustomRugInquiry", p.data.inquiryId, { status: p.data.status });
    return { ok: true, message: "Request updated" };
  });
}

const quoteSchema = z.object({
  inquiryId: idSchema,
  title: f.str(200).pipe(z.string().min(2, "Title is required")),
  description: f.str(10_000).pipe(z.string().min(2, "Describe what is included")),
  price: f.money(),
  shippingCost: f.money(),
  productionDays: f.int(1, 365),
  validDays: f.int(1, 90),
  send: f.bool(),
});

export async function createQuote(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(quoteSchema, fd);
    if (!p.ok) return p.result;
    const d = p.data;
    if (Number(d.price) <= 0) throw new UserFacingError("Enter a price above zero.");
    const quote = await db.$transaction(async (tx) => {
      const inquiry = await tx.customRugInquiry.findUniqueOrThrow({ where: { id: d.inquiryId } });
      if (inquiry.status === "CONVERTED") throw new UserFacingError("This request has already been converted to an order.");
      const n = await nextSequence(tx, "quote", 1001);
      const q = await tx.customQuote.create({
        data: {
          number: `Q-${n}`,
          inquiryId: inquiry.id,
          title: d.title,
          description: d.description,
          price: d.price,
          shippingCost: d.shippingCost,
          productionDays: d.productionDays,
          expiresAt: new Date(Date.now() + d.validDays * 86400_000),
          token: randomBytes(24).toString("base64url"),
          status: d.send ? "SENT" : "DRAFT",
          sentAt: d.send ? new Date() : null,
        },
        include: { inquiry: true },
      });
      // Older open quotes are superseded by the new one.
      await tx.customQuote.updateMany({ where: { inquiryId: inquiry.id, id: { not: q.id }, status: { in: ["DRAFT", "SENT"] } }, data: { status: "CANCELLED" } });
      if (d.send) await tx.customRugInquiry.update({ where: { id: inquiry.id }, data: { status: "QUOTED" } });
      return q;
    });
    if (d.send) await emailQuote(quote.id);
    await logAdmin(user.id, d.send ? "quote.send" : "quote.create", "CustomQuote", quote.id, { number: quote.number, price: d.price });
    return { ok: true, message: d.send ? `Quote ${quote.number} sent to the customer` : `Draft quote ${quote.number} saved` };
  });
}

async function emailQuote(quoteId: string) {
  const q = await db.customQuote.findUniqueOrThrow({ where: { id: quoteId }, include: { inquiry: true } });
  const settings = await getStoreSettings();
  const total = Number(q.price) + Number(q.shippingCost);
  await sendEmail({
    to: q.inquiry.email,
    ...templates.customQuote(
      q.inquiry.fullName,
      q.number,
      q.title,
      `${formatAmount(total.toFixed(2), settings.baseCurrency)} incl. shipping (before any local taxes)`,
      formatDate(q.expiresAt),
      absoluteUrl(`/quote/${q.token}`),
    ),
  });
}

export async function sendQuote(quoteId: string) {
  return guarded(async (user) => {
    const q = await db.customQuote.findUniqueOrThrow({ where: { id: quoteId } });
    if (!["DRAFT", "SENT"].includes(q.status)) throw new UserFacingError("Only draft or sent quotes can be (re)sent.");
    if (q.expiresAt < new Date()) throw new UserFacingError("This quote has expired. Create a new one.");
    await db.$transaction([
      db.customQuote.update({ where: { id: quoteId }, data: { status: "SENT", sentAt: new Date() } }),
      db.customRugInquiry.update({ where: { id: q.inquiryId }, data: { status: "QUOTED" } }),
    ]);
    await emailQuote(quoteId);
    await logAdmin(user.id, "quote.send", "CustomQuote", quoteId);
    return { ok: true, message: "Quote emailed to the customer" };
  });
}

export async function cancelQuote(quoteId: string) {
  return guarded(async (user) => {
    const q = await db.customQuote.findUniqueOrThrow({ where: { id: quoteId }, include: { order: true } });
    if (q.status === "PAID") throw new UserFacingError("Paid quotes cannot be cancelled. Refund the order instead.");
    await db.customQuote.update({ where: { id: quoteId }, data: { status: "CANCELLED" } });
    await logAdmin(user.id, "quote.cancel", "CustomQuote", quoteId);
    return { ok: true, message: "Quote cancelled" };
  });
}
