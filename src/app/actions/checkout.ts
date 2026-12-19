"use server";

import { db } from "@/lib/db";
import { findCurrentCart } from "@/lib/cart";
import { getCurrentUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { failure, zodError, type ActionResult } from "@/lib/action";
import { checkoutSchema, createOrder, createQuoteOrder, startPayment, CheckoutError, type PaymentLaunch } from "@/lib/checkout";
import { confirmPayment } from "@/lib/orders";
import { findAccessibleOrder } from "@/lib/order-access";
import { captureRazorpayPayment, fetchRazorpayPayment, verifyRazorpayCheckoutSignature } from "@/lib/payments/razorpay";
import { toCents } from "@/lib/money";

export async function placeOrder(raw: unknown, expectedTotal: number | null): Promise<ActionResult<{ launch: PaymentLaunch; orderNumber: string; token: string }>> {
  const rl = await rateLimit("checkout", 10, 600);
  if (!rl.ok) return { ok: false, error: "Too many checkout attempts. Please wait a few minutes." };
  const parsed = checkoutSchema.safeParse(raw);
  if (!parsed.success) return zodError(parsed.error);
  try {
    const user = await getCurrentUser();
    const cart = await findCurrentCart();
    if (!cart) return { ok: false, error: "Your cart is empty." };
    const items = await db.cartItem.findMany({ where: { cartId: cart.id } });
    const { order } = await createOrder({
      input: parsed.data,
      items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
      couponCode: cart.couponCode,
      userId: user?.id ?? null,
      cartId: cart.id,
      expectedTotal,
    });
    const launch = await startPayment(order.id, parsed.data.provider);
    return { ok: true, data: { launch, orderNumber: order.number, token: order.accessToken } };
  } catch (err) {
    return failure(err, "We couldn't start your payment. Your card has not been charged — please try again.");
  }
}

export async function retryPayment(number: string, token: string, provider: "RAZORPAY" | "STRIPE"): Promise<ActionResult<{ launch: PaymentLaunch }>> {
  const rl = await rateLimit("retry-payment", 10, 600);
  if (!rl.ok) return { ok: false, error: "Too many attempts. Please wait a few minutes." };
  const order = await findAccessibleOrder(number, token);
  if (!order) return { ok: false, error: "Order not found." };
  try {
    return { ok: true, data: { launch: await startPayment(order.id, provider) } };
  } catch (err) {
    return failure(err);
  }
}

/**
 * Verifies a Razorpay Checkout response: HMAC signature, then the payment's real state
 * fetched from Razorpay's API. The order is only marked paid after both checks pass.
 * Webhooks perform the same confirmation independently (idempotent).
 */
export async function verifyRazorpayPayment(input: {
  orderNumber: string;
  token: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<ActionResult<{ status: string }>> {
  const order = await findAccessibleOrder(input.orderNumber, input.token);
  if (!order) return { ok: false, error: "Order not found." };
  const payment = await db.payment.findUnique({ where: { providerOrderId: input.razorpay_order_id } });
  if (!payment || payment.orderId !== order.id) return { ok: false, error: "Payment does not belong to this order." };
  if (!verifyRazorpayCheckoutSignature(input.razorpay_order_id, input.razorpay_payment_id, input.razorpay_signature)) {
    return { ok: false, error: "Payment verification failed. If you were charged, contact us with your order number." };
  }
  try {
    let rp = await fetchRazorpayPayment(input.razorpay_payment_id);
    if (rp.order_id !== input.razorpay_order_id) return { ok: false, error: "Payment verification failed." };
    if (rp.status === "authorized") rp = await captureRazorpayPayment(rp.id, toCents(payment.amount), payment.currency);
    if (rp.status !== "captured") return { ok: false, error: "Payment is not complete yet. We'll email you once it's confirmed." };
    const result = await confirmPayment({
      provider: "RAZORPAY",
      providerOrderId: rp.order_id,
      providerPaymentId: rp.id,
      amountMinor: rp.amount,
      currency: rp.currency,
      method: rp.method,
      raw: { source: "checkout-callback", paymentId: rp.id, method: rp.method ?? null },
    });
    return { ok: true, data: { status: result.status } };
  } catch (err) {
    return failure(err, "We couldn't confirm your payment yet. If you were charged, it will be confirmed automatically shortly.");
  }
}

export async function placeQuoteOrder(quoteToken: string, raw: unknown): Promise<ActionResult<{ launch: PaymentLaunch; orderNumber: string; token: string }>> {
  const rl = await rateLimit("checkout", 10, 600);
  if (!rl.ok) return { ok: false, error: "Too many checkout attempts. Please wait a few minutes." };
  const parsed = checkoutSchema.omit({ shippingMethodId: true }).safeParse(raw);
  if (!parsed.success) return zodError(parsed.error);
  const quote = await db.customQuote.findUnique({ where: { token: quoteToken } });
  if (!quote) return { ok: false, error: "Quote not found." };
  try {
    const user = await getCurrentUser();
    const { order } = await createQuoteOrder({ quoteId: quote.id, input: parsed.data, userId: user?.id ?? null });
    const launch = await startPayment(order.id, parsed.data.provider);
    return { ok: true, data: { launch, orderNumber: order.number, token: order.accessToken } };
  } catch (err) {
    if (err instanceof CheckoutError) return { ok: false, error: err.message };
    return failure(err);
  }
}
