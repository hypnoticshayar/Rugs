"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { notifyAdmins } from "@/lib/notify";
import type { ActionResult } from "@/lib/action";

const schema = z.object({
  orderItemId: z.string().min(1).max(64),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().min(10, "Please write at least a few words").max(3000),
});

export async function submitReview(input: z.infer<typeof schema>): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Please sign in to leave a review." };
  const rl = await rateLimit("review", 5, 3600, user.id);
  if (!rl.ok) return { ok: false, error: "Too many reviews. Please try later." };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  // Only the buyer of a paid order line may review it, once.
  const item = await db.orderItem.findFirst({
    where: { id: parsed.data.orderItemId, order: { userId: user.id, paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED"] } } },
    include: { review: true },
  });
  if (!item || !item.productId) return { ok: false, error: "You can only review rugs you have purchased." };
  if (item.review) return { ok: false, error: "You have already reviewed this purchase." };

  try {
    await db.productReview.create({
      data: {
        productId: item.productId,
        userId: user.id,
        orderItemId: item.id,
        authorName: user.name.split(" ")[0] + (user.name.split(" ")[1] ? ` ${user.name.split(" ")[1][0]}.` : ""),
        rating: parsed.data.rating,
        title: parsed.data.title || null,
        body: parsed.data.body,
        verifiedPurchase: true,
      },
    });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") return { ok: false, error: "You have already reviewed this purchase." };
    throw err;
  }
  await notifyAdmins("REVIEW", "New review awaiting approval", [`${item.productName}: ${parsed.data.rating}★`], "/admin/reviews", { email: false });
  return { ok: true, message: "Thank you for your review!" };
}
