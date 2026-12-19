import "server-only";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { getCurrentUser, isStaff } from "@/lib/session";

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Returns an order only if the requester may see it: its owner, staff, or anyone holding
 * the order's secret access token (sent only in the customer's emails / success redirect).
 */
export async function findAccessibleOrder(number: string, token?: string | null) {
  const order = await db.order.findUnique({ where: { number } });
  if (!order) return null;
  if (token && safeEqual(token, order.accessToken)) return order;
  const user = await getCurrentUser();
  if (user && (order.userId === user.id || isStaff(user))) return order;
  return null;
}
