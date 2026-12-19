import "server-only";
import { db, type Tx } from "@/lib/db";
import { formatAmount, fromCents, toCents } from "@/lib/money";
import { sendEmail } from "@/lib/email/send";
import { templates, type EmailOrderSummary } from "@/lib/email/templates";
import { notifyAdmins } from "@/lib/notify";
import { commitReservation, deductStock, OutOfStockError, releaseReservation, restock } from "@/lib/inventory";
import { ORDER_STATUS_LABELS } from "@/lib/constants";
import { checkTransition, NOTIFY_STATUSES, TRANSITION_MESSAGES } from "@/lib/order-status";
import { absoluteUrl } from "@/lib/utils";
import { logAdmin } from "@/lib/audit";
import type { OrderStatus, PaymentProvider, Prisma } from "@/generated/prisma/client";
import { refundRazorpayPayment } from "@/lib/payments/razorpay";
import { refundStripePayment } from "@/lib/payments/stripe";

export class OrderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderError";
  }
}

/** Atomic counter (order / inquiry / quote numbers). */
export async function nextSequence(tx: Tx, name: string, start: number): Promise<number> {
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "CounterSequence" ("name", "value") VALUES (${name}, ${start})
    ON CONFLICT ("name") DO UPDATE SET "value" = "CounterSequence"."value" + 1
    RETURNING "value"`;
  return Number(rows[0].value);
}

export function orderTrackingUrl(order: { number: string; accessToken: string }): string {
  return absoluteUrl(`/track-order?order=${encodeURIComponent(order.number)}&token=${encodeURIComponent(order.accessToken)}`);
}

type OrderForEmail = Prisma.OrderGetPayload<{ include: { items: true } }>;

export function orderEmailSummary(order: OrderForEmail): EmailOrderSummary {
  const fmt = (v: Prisma.Decimal | number | string) => formatAmount(v, order.currency);
  return {
    number: order.number,
    lines: order.items.map((i) => ({ name: i.productName, variant: i.variantName, quantity: i.quantity, total: fmt(i.lineTotal) })),
    subtotal: fmt(order.subtotal),
    discount: toCents(order.discountTotal) > 0 ? fmt(order.discountTotal) : null,
    shipping: toCents(order.shippingTotal) === 0 ? "Free" : fmt(order.shippingTotal),
    tax: toCents(order.taxTotal) > 0 ? `${fmt(order.taxTotal)}${order.taxInclusive ? " (included)" : ""}` : null,
    total: fmt(order.total),
    url: orderTrackingUrl(order),
    dutiesNote: order.dutiesNote,
  };
}

function stockLines(items: { variantId: string | null; quantity: number; sku: string | null }[]) {
  return items.filter((i) => i.variantId).map((i) => ({ variantId: i.variantId!, quantity: i.quantity, sku: i.sku }));
}

// ─────────────────────────────────────────────────────────────
// Payment confirmation (idempotent)
// ─────────────────────────────────────────────────────────────

export interface ConfirmPaymentInput {
  provider: PaymentProvider;
  providerOrderId: string;
  providerPaymentId: string;
  amountMinor: number;
  currency: string;
  method?: string | null;
  raw?: Prisma.InputJsonValue;
}

export type ConfirmResult = { status: "confirmed" | "already_paid" | "on_hold"; orderId: string };

/**
 * Marks a payment and its order as paid. Safe to call any number of times, from
 * the browser-callback verification and from webhooks concurrently: the payment
 * row is locked with SELECT … FOR UPDATE and a PAID payment is never re-processed.
 * Callers MUST have verified the payment with the provider (signature + API/webhook).
 */
export async function confirmPayment(input: ConfirmPaymentInput): Promise<ConfirmResult> {
  const result = await db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Payment" WHERE "providerOrderId" = ${input.providerOrderId} AND "provider"::text = ${input.provider} FOR UPDATE`;
    if (!locked.length) throw new OrderError(`Unknown ${input.provider} payment ${input.providerOrderId}`);
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: locked[0].id } });
    const order = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId }, include: { items: true } });

    if (payment.status === "PAID" || payment.status === "REFUNDED" || payment.status === "PARTIALLY_REFUNDED") {
      return { status: "already_paid" as const, orderId: order.id, order };
    }
    if (input.amountMinor !== toCents(payment.amount) || input.currency.toUpperCase() !== payment.currency.toUpperCase()) {
      // Never accept a payment for a different amount/currency than the order.
      await tx.payment.update({
        where: { id: payment.id },
        data: { failureReason: `Amount mismatch: got ${input.amountMinor} ${input.currency}`, raw: input.raw },
      });
      throw new OrderError("Payment amount does not match the order total");
    }

    await tx.payment.update({
      where: { id: payment.id },
      data: { status: "PAID", providerPaymentId: input.providerPaymentId, method: input.method ?? undefined, raw: input.raw, failureReason: null },
    });

    // Inventory: commit the reservation, or deduct afresh if it already expired.
    let nextStatus: OrderStatus = "PAYMENT_CONFIRMED";
    let holdNote: string | null = null;
    const lines = stockLines(order.items);
    if (order.inventoryState === "RESERVED") {
      await commitReservation(tx, lines, order.id);
    } else if (order.inventoryState === "RELEASED" || order.inventoryState === "NONE") {
      try {
        await tx.$executeRaw`SAVEPOINT deduct_stock`;
        await deductStock(tx, lines, order.id);
        await tx.$executeRaw`RELEASE SAVEPOINT deduct_stock`;
      } catch (err) {
        if (!(err instanceof OutOfStockError)) throw err;
        await tx.$executeRaw`ROLLBACK TO SAVEPOINT deduct_stock`;
        nextStatus = "ON_HOLD";
        holdNote = `Payment received after reservation expired and ${err.sku} is no longer in stock. Review and refund or arrange production.`;
      }
    }
    const now = new Date();
    await tx.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: "PAID",
        status: nextStatus,
        paidAt: now,
        placedAt: order.placedAt ?? now,
        cancelledAt: null,
        inventoryState: holdNote ? order.inventoryState : "COMMITTED",
        reservationExpiresAt: null,
      },
    });
    await tx.orderStatusHistory.create({
      data: { orderId: order.id, status: "PAYMENT_CONFIRMED", note: `Payment received via ${input.provider === "RAZORPAY" ? "Razorpay" : "Stripe"}` },
    });
    if (holdNote) {
      await tx.orderStatusHistory.create({ data: { orderId: order.id, status: "ON_HOLD", note: holdNote, customerVisible: false } });
    }
    // Coupon usage was reserved at checkout; if the order had been expired, re-count it.
    if (order.couponCode && order.status === "CANCELLED") {
      const usage = await tx.couponUsage.findUnique({ where: { orderId: order.id } });
      if (usage) await tx.coupon.update({ where: { id: usage.couponId }, data: { usedCount: { increment: 1 } } });
    }
    for (const item of order.items) {
      if (item.productId) await tx.product.update({ where: { id: item.productId }, data: { salesCount: { increment: item.quantity } } });
    }
    if (order.cartId) await tx.cartItem.deleteMany({ where: { cartId: order.cartId } });
    if (order.cartId) await tx.cart.updateMany({ where: { id: order.cartId }, data: { couponCode: null } });
    if (order.customQuoteId) await tx.customQuote.update({ where: { id: order.customQuoteId }, data: { status: "PAID" } });
    return { status: holdNote ? ("on_hold" as const) : ("confirmed" as const), orderId: order.id, order };
  });

  if (result.status !== "already_paid") {
    const order = result.order;
    await sendEmail({ to: order.email, ...templates.orderConfirmation(orderEmailSummary(order)) });
    await notifyAdmins(
      "NEW_ORDER",
      `New order ${order.number}`,
      [`${order.email}`, `Total: ${formatAmount(order.total, order.currency)}`, `Ship to: ${order.shippingCountry}`, ...(result.status === "on_hold" ? ["⚠ Placed ON HOLD — stock unavailable"] : [])],
      `/admin/orders/${order.id}`,
    );
    await checkLowStock(order.items.map((i) => i.variantId).filter((v): v is string => Boolean(v)));
  }
  return { status: result.status, orderId: result.orderId };
}

export async function checkLowStock(variantIds: string[]) {
  if (!variantIds.length) return;
  const rows = await db.inventory.findMany({
    where: { variantId: { in: variantIds }, trackInventory: true },
    include: { variant: { select: { sku: true, name: true, product: { select: { title: true, id: true } } } } },
  });
  for (const inv of rows) {
    if (inv.quantity - inv.reserved <= inv.lowStockThreshold) {
      await notifyAdmins(
        "LOW_INVENTORY",
        `Low stock: ${inv.variant.product.title}`,
        [`${inv.variant.name} (${inv.variant.sku})`, `On hand: ${inv.quantity}, reserved: ${inv.reserved}`],
        `/admin/inventory?q=${encodeURIComponent(inv.variant.sku)}`,
      );
    }
  }
}

export async function failPayment(provider: PaymentProvider, providerOrderId: string, reason: string, raw?: Prisma.InputJsonValue) {
  const payment = await db.payment.findUnique({ where: { providerOrderId }, include: { order: true } });
  if (!payment || payment.provider !== provider || payment.status !== "PENDING") return;
  await db.payment.update({ where: { id: payment.id }, data: { status: "FAILED", failureReason: reason.slice(0, 500), raw } });
  // The order stays PENDING_PAYMENT so the customer can retry until the reservation expires.
  await notifyAdmins("PAYMENT_FAILED", `Payment failed for ${payment.order.number}`, [payment.order.email, reason], `/admin/orders/${payment.orderId}`, {
    email: false,
  });
}

// ─────────────────────────────────────────────────────────────
// Expiry & cancellation
// ─────────────────────────────────────────────────────────────

async function releaseOrderHolds(tx: Tx, order: { id: string; inventoryState: string; items: { variantId: string | null; quantity: number; sku: string | null }[] }) {
  if (order.inventoryState === "RESERVED") {
    await releaseReservation(tx, stockLines(order.items), order.id);
    await tx.order.update({ where: { id: order.id }, data: { inventoryState: "RELEASED" } });
  }
  const usage = await tx.couponUsage.findUnique({ where: { orderId: order.id } });
  if (usage) {
    await tx.$executeRaw`UPDATE "Coupon" SET "usedCount" = GREATEST("usedCount" - 1, 0) WHERE "id" = ${usage.couponId}`;
  }
}

/** Cancels unpaid orders whose stock reservation has expired. Idempotent; run from cron. */
export async function expirePendingOrders(now = new Date()): Promise<number> {
  const stale = await db.order.findMany({
    where: { status: "PENDING_PAYMENT", paymentStatus: { in: ["PENDING", "FAILED"] }, reservationExpiresAt: { lt: now } },
    select: { id: true },
    take: 200,
  });
  let count = 0;
  for (const { id } of stale) {
    const done = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${id} FOR UPDATE`;
      const order = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
      if (order.status !== "PENDING_PAYMENT" || order.paymentStatus === "PAID") return false;
      await releaseOrderHolds(tx, order);
      await tx.order.update({ where: { id }, data: { status: "CANCELLED", paymentStatus: "CANCELLED", cancelledAt: now } });
      await tx.payment.updateMany({ where: { orderId: id, status: "PENDING" }, data: { status: "CANCELLED" } });
      await tx.orderStatusHistory.create({
        data: { orderId: id, status: "CANCELLED", note: "Payment was not completed in time; the order was cancelled automatically.", customerVisible: true },
      });
      if (order.customQuoteId) await tx.customQuote.update({ where: { id: order.customQuoteId }, data: { status: "SENT" } });
      return true;
    });
    if (done) count++;
  }
  return count;
}

// ─────────────────────────────────────────────────────────────
// Admin operations
// ─────────────────────────────────────────────────────────────

export async function updateOrderStatus(input: {
  orderId: string;
  status: OrderStatus;
  note?: string | null;
  customerVisible?: boolean;
  notifyCustomer?: boolean;
  actorId: string;
  restockOnCancel?: boolean;
}) {
  const order = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${input.orderId} FOR UPDATE`;
    const current = await tx.order.findUniqueOrThrow({ where: { id: input.orderId }, include: { items: true } });
    const err = checkTransition(current.status, input.status, current.paymentStatus);
    if (err) throw new OrderError(TRANSITION_MESSAGES[err]);

    const data: Prisma.OrderUpdateInput = { status: input.status };
    if (input.status === "DELIVERED") data.deliveredAt = new Date();
    if (input.status === "CANCELLED") {
      data.cancelledAt = new Date();
      if (current.paymentStatus === "PENDING" || current.paymentStatus === "FAILED") {
        await releaseOrderHolds(tx, current);
        data.paymentStatus = "CANCELLED";
        await tx.payment.updateMany({ where: { orderId: current.id, status: "PENDING" }, data: { status: "CANCELLED" } });
      } else if (input.restockOnCancel && current.inventoryState === "COMMITTED") {
        await restock(tx, stockLines(current.items), current.id, "ORDER_CANCELLED", input.actorId);
        data.inventoryState = "RESTOCKED";
      }
    }
    if (input.status === "RETURNED" && input.restockOnCancel && current.inventoryState === "COMMITTED") {
      await restock(tx, stockLines(current.items), current.id, "RETURNED", input.actorId);
      data.inventoryState = "RESTOCKED";
    }
    const updated = await tx.order.update({ where: { id: current.id }, data, include: { items: true, shipments: { orderBy: { createdAt: "desc" }, take: 1 } } });
    await tx.orderStatusHistory.create({
      data: {
        orderId: current.id,
        status: input.status,
        note: input.note?.trim() || null,
        customerVisible: input.customerVisible ?? true,
        actorId: input.actorId,
      },
    });
    await logAdmin(input.actorId, "order.status", "Order", current.id, { from: current.status, to: input.status }, tx);
    return updated;
  });

  const shouldNotify = input.notifyCustomer ?? NOTIFY_STATUSES.includes(input.status);
  if (shouldNotify) {
    const s = order.shipments[0];
    await sendEmail({
      to: order.email,
      ...templates.orderStatus(
        order.number,
        ORDER_STATUS_LABELS[input.status],
        input.customerVisible === false ? null : input.note ?? null,
        orderTrackingUrl(order),
        s?.trackingNumber && ["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(input.status)
          ? { carrier: s.carrier, number: s.trackingNumber, url: s.trackingUrl }
          : null,
      ),
    });
  }
  return order;
}

export async function upsertShipment(input: {
  orderId: string;
  shipmentId?: string | null;
  carrier: string;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  estimatedDelivery?: Date | null;
  markShipped: boolean;
  notifyCustomer: boolean;
  actorId: string;
}) {
  const order = await db.order.findUniqueOrThrow({ where: { id: input.orderId } });
  if (order.paymentStatus !== "PAID" && order.paymentStatus !== "PARTIALLY_REFUNDED") {
    throw new OrderError("Shipments can only be added to paid orders.");
  }
  const data = {
    carrier: input.carrier,
    trackingNumber: input.trackingNumber || null,
    trackingUrl: input.trackingUrl || null,
    estimatedDelivery: input.estimatedDelivery ?? null,
  };
  const shipment = input.shipmentId
    ? await db.shipment.update({ where: { id: input.shipmentId, orderId: order.id }, data })
    : await db.shipment.create({ data: { ...data, orderId: order.id, shippedAt: input.markShipped ? new Date() : null } });
  if (input.estimatedDelivery) {
    await db.order.update({ where: { id: order.id }, data: { estimatedDeliveryMax: input.estimatedDelivery } });
  }
  await logAdmin(input.actorId, input.shipmentId ? "shipment.update" : "shipment.create", "Order", order.id, data);

  const canShip = !["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"].includes(order.status);
  if (input.markShipped && canShip) {
    await updateOrderStatus({
      orderId: order.id,
      status: "SHIPPED",
      note: `Shipped with ${input.carrier}${input.trackingNumber ? ` — tracking ${input.trackingNumber}` : ""}`,
      actorId: input.actorId,
      notifyCustomer: input.notifyCustomer,
    });
  } else if (input.notifyCustomer && shipment.trackingNumber) {
    await sendEmail({
      to: order.email,
      ...templates.orderStatus(order.number, "Tracking information updated", null, orderTrackingUrl(order), {
        carrier: shipment.carrier,
        number: shipment.trackingNumber,
        url: shipment.trackingUrl,
      }),
    });
  }
  return shipment;
}

/**
 * Issues a refund through the payment provider and records it. Refund status
 * starts PENDING (Razorpay) or as reported (Stripe) and is finalised by webhooks.
 */
export async function refundOrder(input: { orderId: string; amount: string; reason?: string | null; restockItems: boolean; actorId: string }) {
  const order = await db.order.findUniqueOrThrow({
    where: { id: input.orderId },
    include: { payments: { where: { status: { in: ["PAID", "PARTIALLY_REFUNDED"] } } }, items: true },
  });
  const payment = order.payments[0];
  if (!payment || !payment.providerPaymentId) throw new OrderError("This order has no captured payment to refund.");
  const amountMinor = toCents(input.amount);
  const refundable = toCents(order.total) - toCents(order.refundedTotal);
  if (amountMinor <= 0) throw new OrderError("Refund amount must be greater than zero.");
  if (amountMinor > refundable) throw new OrderError(`You can refund at most ${formatAmount(fromCents(refundable), order.currency)}.`);

  const pendingRefund = await db.refund.create({
    data: {
      orderId: order.id,
      paymentId: payment.id,
      amount: fromCents(amountMinor),
      currency: order.currency,
      reason: input.reason ?? null,
      actorId: input.actorId,
    },
  });

  let providerRefundId: string;
  let succeeded = false;
  try {
    if (payment.provider === "RAZORPAY") {
      const r = await refundRazorpayPayment(payment.providerPaymentId, amountMinor, { orderNumber: order.number }, pendingRefund.id);
      providerRefundId = r.id;
      succeeded = r.status === "processed";
    } else {
      const r = await refundStripePayment(payment.providerPaymentId, amountMinor, `refund_${pendingRefund.id}`);
      providerRefundId = r.id;
      succeeded = r.status === "succeeded";
    }
  } catch (err) {
    await db.refund.update({ where: { id: pendingRefund.id }, data: { status: "FAILED" } });
    throw new OrderError(`The payment provider rejected the refund: ${err instanceof Error ? err.message : "unknown error"}`);
  }

  const rate = Number(order.exchangeRate.toString()) || 1;
  const refundedMinor = toCents(order.refundedTotal) + amountMinor;
  const full = refundedMinor >= toCents(order.total);
  await db.$transaction(async (tx) => {
    await tx.refund.update({ where: { id: pendingRefund.id }, data: { providerRefundId, status: succeeded ? "SUCCEEDED" : "PENDING" } });
    await tx.payment.update({ where: { id: payment.id }, data: { status: full ? "REFUNDED" : "PARTIALLY_REFUNDED" } });
    await tx.order.update({
      where: { id: order.id },
      data: {
        refundedTotal: fromCents(refundedMinor),
        refundedTotalBase: fromCents(Math.round(refundedMinor / rate)),
        paymentStatus: full ? "REFUNDED" : "PARTIALLY_REFUNDED",
        status: full ? "REFUNDED" : undefined,
      },
    });
    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        status: full ? "REFUNDED" : order.status,
        note: `${full ? "Full" : "Partial"} refund of ${formatAmount(fromCents(amountMinor), order.currency)} issued${input.reason ? ` — ${input.reason}` : ""}`,
        actorId: input.actorId,
      },
    });
    if (input.restockItems && order.inventoryState === "COMMITTED") {
      await restock(tx, stockLines(order.items), order.id, "RETURNED", input.actorId);
      await tx.order.update({ where: { id: order.id }, data: { inventoryState: "RESTOCKED" } });
    }
    await logAdmin(input.actorId, "order.refund", "Order", order.id, { amount: fromCents(amountMinor), providerRefundId }, tx);
  });

  await sendEmail({ to: order.email, ...templates.refund(order.number, formatAmount(fromCents(amountMinor), order.currency), orderTrackingUrl(order)) });
  return { providerRefundId, full };
}

/** Called from webhooks when a provider finalises a refund. */
export async function settleRefund(providerRefundId: string, succeeded: boolean) {
  const refund = await db.refund.findUnique({ where: { providerRefundId } });
  if (!refund || refund.status !== "PENDING") return;
  await db.$transaction(async (tx) => {
    await tx.refund.update({ where: { id: refund.id }, data: { status: succeeded ? "SUCCEEDED" : "FAILED" } });
    if (succeeded) return;
    // Roll the refunded totals back so the order reflects money actually returned.
    const order = await tx.order.findUniqueOrThrow({ where: { id: refund.orderId } });
    const rate = Number(order.exchangeRate.toString()) || 1;
    const refunded = Math.max(0, toCents(order.refundedTotal) - toCents(refund.amount));
    const paymentStatus = refunded === 0 ? "PAID" : "PARTIALLY_REFUNDED";
    await tx.order.update({
      where: { id: order.id },
      data: {
        refundedTotal: fromCents(refunded),
        refundedTotalBase: fromCents(Math.round(refunded / rate)),
        paymentStatus,
        status: order.status === "REFUNDED" ? "ON_HOLD" : undefined,
      },
    });
    await tx.payment.update({ where: { id: refund.paymentId }, data: { status: paymentStatus } });
    await tx.orderStatusHistory.create({
      data: { orderId: order.id, status: order.status === "REFUNDED" ? "ON_HOLD" : order.status, note: "A refund failed at the payment provider.", customerVisible: false },
    });
  });
  if (!succeeded) {
    await notifyAdmins("REFUND_REQUEST", "Refund failed at payment provider", [`Refund ${providerRefundId}`], `/admin/orders/${refund.orderId}`);
  }
}
