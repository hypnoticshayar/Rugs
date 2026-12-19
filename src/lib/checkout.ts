import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { buildQuote, type Quote } from "@/lib/cart";
import { convertCents, fromCents, toCents } from "@/lib/money";
import { reserveStock, OutOfStockError } from "@/lib/inventory";
import { expirePendingOrders, nextSequence, OrderError, orderTrackingUrl } from "@/lib/orders";
import { getStoreSettings, resolveRate } from "@/lib/currency";
import { isValidCountry, NO_POSTAL_CODE } from "@/lib/countries";
import { createRazorpayOrder, razorpayConfigured, razorpayKeyId } from "@/lib/payments/razorpay";
import { createStripeCheckoutSession, stripeConfigured } from "@/lib/payments/stripe";
import { absoluteUrl } from "@/lib/utils";
import { findZone, toZoneInput } from "@/lib/shipping";
import { percentOf } from "@/lib/money";
import type { Order, PaymentProvider, Prisma } from "@/generated/prisma/client";

// ─────────────────────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────────────────────

const text = (max: number) => z.string().trim().max(max);

export const addressSchema = z
  .object({
    fullName: text(120).min(2, "Enter the recipient's full name"),
    company: text(120).optional().or(z.literal("")),
    line1: text(200).min(3, "Enter the street address"),
    line2: text(200).optional().or(z.literal("")),
    city: text(100).min(2, "Enter the city"),
    state: text(100).optional().or(z.literal("")),
    postalCode: text(20).optional().or(z.literal("")),
    country: z.string().length(2).refine(isValidCountry, "Select a valid country"),
    phone: text(30).regex(/^\+?[0-9 ()-]{6,30}$/, "Enter a valid phone number").optional().or(z.literal("")),
  })
  .superRefine((a, ctx) => {
    if (!NO_POSTAL_CODE.has(a.country) && !a.postalCode) {
      ctx.addIssue({ code: "custom", path: ["postalCode"], message: "Enter a postal code" });
    }
  });

export type AddressInput = z.infer<typeof addressSchema>;

export const checkoutSchema = z.object({
  idempotencyKey: z.string().min(16).max(80),
  email: z.email("Enter a valid email address").max(200),
  phone: text(30).regex(/^\+?[0-9 ()-]{6,30}$/, "Enter a valid phone number with country code"),
  shipping: addressSchema,
  billingSameAsShipping: z.boolean(),
  billing: addressSchema.optional(),
  shippingMethodId: z.string().min(1, "Choose a shipping method"),
  currency: z.string().length(3),
  provider: z.enum(["RAZORPAY", "STRIPE"]),
  customerNote: text(1000).optional(),
  saveAddress: z.boolean().optional(),
  acceptDuties: z.literal(true, { error: "Please acknowledge the duties and taxes information" }),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;

export function availableProviders(): PaymentProvider[] {
  const list: PaymentProvider[] = [];
  if (razorpayConfigured()) list.push("RAZORPAY");
  if (stripeConfigured()) list.push("STRIPE");
  return list;
}

// ─────────────────────────────────────────────────────────────
// Order creation
// ─────────────────────────────────────────────────────────────

export class CheckoutError extends Error {
  constructor(message: string, public readonly code: "PRICE_CHANGED" | "OUT_OF_STOCK" | "INVALID" | "COUPON" | "PAYMENT" = "INVALID") {
    super(message);
    this.name = "CheckoutError";
  }
}

function addressData(a: AddressInput) {
  return {
    fullName: a.fullName,
    company: a.company || null,
    line1: a.line1,
    line2: a.line2 || null,
    city: a.city,
    state: a.state || null,
    postalCode: a.postalCode || null,
    country: a.country.toUpperCase(),
    phone: a.phone || null,
  };
}

/** Converts every base-currency amount in a quote into the charged currency consistently. */
export function convertQuoteAmounts(quote: Quote, rate: number) {
  const lines = quote.lines
    .filter((l) => !l.issue)
    .map((l) => {
      const sub = convertCents(l.lineSubtotal, rate);
      const disc = convertCents(l.discount, rate);
      return { key: l.key, unit: convertCents(l.unitPrice, rate), compareAt: l.compareAtPrice ? convertCents(l.compareAtPrice, rate) : null, sub, disc, total: sub - disc };
    });
  const subtotal = lines.reduce((s, l) => s + l.sub, 0);
  const discount = lines.reduce((s, l) => s + l.disc, 0);
  const shipping = convertCents(quote.pricing.shipping, rate);
  const tax = convertCents(quote.pricing.tax, rate);
  const inclusive = quote.zone?.taxInclusive ?? false;
  const total = subtotal - discount + shipping + (inclusive ? 0 : tax);
  return { lines, subtotal, discount, shipping, tax, total };
}

export interface CreateOrderParams {
  input: CheckoutInput;
  items: { variantId: string; quantity: number }[];
  couponCode: string | null;
  userId: string | null;
  cartId: string | null;
  /** Expected total in charged currency (minor units) the customer saw; rejects if prices changed. */
  expectedTotal?: number | null;
}

export async function createOrder(params: CreateOrderParams): Promise<{ order: Order; created: boolean }> {
  const { input } = params;
  const existing = await db.order.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) return { order: existing, created: false };

  if (params.items.length === 0) throw new CheckoutError("Your cart is empty.");
  // Release stock held by abandoned checkouts first, so it does not depend on cron frequency.
  await expirePendingOrders().catch((err) => console.error("[checkout] expiry sweep failed", err));
  const email = input.email.toLowerCase();
  const settings = await getStoreSettings();
  const { code: currency, rate, base } = await resolveRate(input.currency);

  try {
    const order = await db.$transaction(
      async (tx) => {
        // Re-price everything inside the transaction from database values only.
        const quote = await buildQuote({
          items: params.items,
          country: input.shipping.country,
          shippingMethodId: input.shippingMethodId,
          couponCode: params.couponCode,
          customer: { userId: params.userId, email },
          client: tx,
        });
        if (quote.issues.length) throw new CheckoutError(quote.issues[0], "OUT_OF_STOCK");
        if (!quote.selectedShipping || quote.selectedShipping.methodId !== input.shippingMethodId)
          throw new CheckoutError("The selected shipping method is not available for this destination. Please choose again.", "PRICE_CHANGED");
        if (params.couponCode && quote.couponMessage) throw new CheckoutError(quote.couponMessage, "COUPON");

        const amounts = convertQuoteAmounts(quote, rate);
        if (params.expectedTotal != null && params.expectedTotal !== amounts.total) {
          throw new CheckoutError("Prices or availability changed while you were checking out. Please review your order.", "PRICE_CHANGED");
        }

        const number = `TTR-${await nextSequence(tx, "order", 100001)}`;
        const now = new Date();
        const validLines = quote.lines.filter((l) => !l.issue);
        const created = await tx.order.create({
          data: {
            number,
            userId: params.userId,
            email,
            phone: input.phone,
            status: "PENDING_PAYMENT",
            paymentStatus: "PENDING",
            currency,
            exchangeRate: rate.toString(),
            baseCurrency: base,
            subtotal: fromCents(amounts.subtotal),
            discountTotal: fromCents(amounts.discount),
            shippingTotal: fromCents(amounts.shipping),
            taxTotal: fromCents(amounts.tax),
            total: fromCents(amounts.total),
            subtotalBase: fromCents(quote.pricing.subtotal),
            discountTotalBase: fromCents(quote.pricing.discountTotal),
            shippingTotalBase: fromCents(quote.pricing.shipping),
            taxTotalBase: fromCents(quote.pricing.tax),
            totalBase: fromCents(quote.pricing.total),
            taxInclusive: quote.zone?.taxInclusive ?? false,
            couponCode: quote.couponId ? quote.couponCode : null,
            appliedDiscounts: quote.pricing.appliedDiscounts.map((d) => ({ ...d, amount: fromCents(d.amount) })),
            shippingMethodId: quote.selectedShipping.methodId,
            shippingMethodName: quote.selectedShipping.name,
            shippingCountry: input.shipping.country.toUpperCase(),
            dutiesPolicy: quote.zone?.dutiesPolicy ?? "BUYER_PAYS",
            dutiesNote: quote.zone?.dutiesNote ?? null,
            estimatedDeliveryMin: quote.estimate?.min,
            estimatedDeliveryMax: quote.estimate?.max,
            customerNote: input.customerNote || null,
            accessToken: randomBytes(24).toString("base64url"),
            idempotencyKey: input.idempotencyKey,
            reservationExpiresAt: new Date(now.getTime() + settings.pendingOrderTtlMin * 60_000),
            inventoryState: "RESERVED",
            cartId: params.cartId,
            paymentProvider: input.provider,
            items: {
              create: validLines.map((l) => {
                const a = amounts.lines.find((x) => x.key === l.key)!;
                return {
                  productId: l.productId,
                  variantId: l.variantId,
                  productName: l.productTitle,
                  productSlug: l.productSlug,
                  variantName: l.variantName,
                  sku: l.sku,
                  imageUrl: l.imageUrl,
                  attributes: { size: l.size, color: l.color } as Prisma.InputJsonValue,
                  categoryIds: l.categoryIds,
                  quantity: l.quantity,
                  unitPrice: fromCents(a.unit),
                  compareAtPrice: a.compareAt != null ? fromCents(a.compareAt) : null,
                  discountAmount: fromCents(a.disc),
                  lineTotal: fromCents(a.total),
                  lineTotalBase: fromCents(l.lineTotal),
                  productionDays: l.productionDays,
                  madeToOrder: l.madeToOrder,
                };
              }),
            },
            addresses: {
              create: [
                { type: "SHIPPING", ...addressData(input.shipping) },
                { type: "BILLING", ...addressData(input.billingSameAsShipping || !input.billing ? input.shipping : input.billing) },
              ],
            },
            statusHistory: { create: { status: "PENDING_PAYMENT", note: "Order created, awaiting payment", customerVisible: true } },
          },
        });

        await reserveStock(tx, validLines.map((l) => ({ variantId: l.variantId, quantity: l.quantity, sku: l.sku })), created.id);

        // Coupon: atomic global limit check + per-customer usage record.
        if (quote.couponId) {
          const ok = await tx.$executeRaw`
            UPDATE "Coupon" SET "usedCount" = "usedCount" + 1
            WHERE "id" = ${quote.couponId} AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit")`;
          if (ok !== 1) throw new CheckoutError("This coupon has just reached its usage limit.", "COUPON");
          await tx.couponUsage.create({
            data: {
              couponId: quote.couponId,
              orderId: created.id,
              userId: params.userId,
              email,
              discountAmount: fromCents(quote.pricing.couponDiscount),
            },
          });
        }
        // Automatic discounts with usage limits.
        for (const d of quote.pricing.appliedDiscounts) {
          await tx.$executeRaw`UPDATE "Discount" SET "usedCount" = "usedCount" + 1 WHERE "id" = ${d.id}`;
        }

        if (params.userId && input.saveAddress) {
          const count = await tx.address.count({ where: { userId: params.userId } });
          if (count < 20) {
            await tx.address.create({
              data: { userId: params.userId, ...addressData(input.shipping), isDefaultShipping: count === 0, isDefaultBilling: count === 0 },
            });
          }
        }
        return created;
      },
      { isolationLevel: "ReadCommitted", timeout: 20_000 },
    );
    return { order, created: true };
  } catch (err) {
    // Concurrent duplicate submit with the same idempotency key.
    if ((err as { code?: string }).code === "P2002") {
      const dup = await db.order.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (dup) return { order: dup, created: false };
    }
    if (err instanceof OutOfStockError) throw new CheckoutError("Sorry — one of your rugs just sold out. Please review your cart.", "OUT_OF_STOCK");
    throw err;
  }
}

// ─────────────────────────────────────────────────────────────
// Payment launch
// ─────────────────────────────────────────────────────────────

export type PaymentLaunch =
  | {
      provider: "RAZORPAY";
      keyId: string;
      razorpayOrderId: string;
      amount: number;
      currency: string;
      orderNumber: string;
      email: string;
      phone: string | null;
      name: string;
      successUrl: string;
    }
  | { provider: "STRIPE"; url: string };

export async function startPayment(orderId: string, provider: PaymentProvider): Promise<PaymentLaunch> {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { addresses: true, payments: true } });
  if (order.paymentStatus === "PAID") throw new CheckoutError("This order has already been paid.", "PAYMENT");
  if (order.status !== "PENDING_PAYMENT") throw new CheckoutError("This order can no longer be paid. Please place a new order.", "PAYMENT");
  if (!availableProviders().includes(provider)) throw new CheckoutError("This payment method is not available.", "PAYMENT");

  const amount = toCents(order.total);
  const successUrl = absoluteUrl(`/checkout/success?order=${encodeURIComponent(order.number)}&token=${encodeURIComponent(order.accessToken)}`);
  const shippingName = order.addresses.find((a) => a.type === "SHIPPING")?.fullName ?? "";

  if (provider === "RAZORPAY") {
    let payment = order.payments.find((p) => p.provider === "RAZORPAY" && (p.status === "PENDING" || p.status === "FAILED"));
    if (!payment) {
      const rzp = await createRazorpayOrder({ amount, currency: order.currency, receipt: order.number, notes: { orderId: order.id, orderNumber: order.number } });
      payment = await db.payment.create({
        data: { orderId: order.id, provider: "RAZORPAY", providerOrderId: rzp.id, amount: order.total, currency: order.currency },
      });
    } else if (payment.status === "FAILED") {
      payment = await db.payment.update({ where: { id: payment.id }, data: { status: "PENDING" } });
    }
    await db.order.update({ where: { id: order.id }, data: { paymentProvider: "RAZORPAY" } });
    return {
      provider: "RAZORPAY",
      keyId: razorpayKeyId(),
      razorpayOrderId: payment.providerOrderId,
      amount,
      currency: order.currency,
      orderNumber: order.number,
      email: order.email,
      phone: order.phone,
      name: shippingName,
      successUrl,
    };
  }

  // Stripe: a new Checkout Session per attempt (sessions expire); older pending ones are superseded.
  await db.payment.updateMany({ where: { orderId: order.id, provider: "STRIPE", status: "PENDING" }, data: { status: "CANCELLED" } });
  const attempt = order.payments.filter((p) => p.provider === "STRIPE").length + 1;
  const session = await createStripeCheckoutSession({
    orderId: order.id,
    orderNumber: order.number,
    amount,
    currency: order.currency,
    email: order.email,
    successUrl,
    cancelUrl: absoluteUrl(`/checkout/pay/${encodeURIComponent(order.number)}?token=${encodeURIComponent(order.accessToken)}&cancelled=1`),
    idempotencyKey: `${order.idempotencyKey}-stripe-${attempt}`,
  });
  await db.payment.create({
    data: { orderId: order.id, provider: "STRIPE", providerOrderId: session.id, amount: order.total, currency: order.currency },
  });
  await db.order.update({ where: { id: order.id }, data: { paymentProvider: "STRIPE" } });
  if (!session.url) throw new CheckoutError("Stripe did not return a checkout URL.", "PAYMENT");
  return { provider: "STRIPE", url: session.url };
}

// ─────────────────────────────────────────────────────────────
// Custom quote checkout
// ─────────────────────────────────────────────────────────────

export async function createQuoteOrder(params: {
  quoteId: string;
  input: Omit<CheckoutInput, "shippingMethodId"> & { shippingMethodId?: string };
  userId: string | null;
}): Promise<{ order: Order; created: boolean }> {
  const { input } = params;
  const existing = await db.order.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) return { order: existing, created: false };
  const { code: currency, rate, base } = await resolveRate(input.currency);
  const settings = await getStoreSettings();
  const email = input.email.toLowerCase();

  const order = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "CustomQuote" WHERE "id" = ${params.quoteId} FOR UPDATE`;
    const quote = await tx.customQuote.findUniqueOrThrow({ where: { id: params.quoteId }, include: { inquiry: true, order: true } });
    if (quote.status !== "SENT" && quote.status !== "ACCEPTED") throw new CheckoutError("This quote is no longer available.");
    if (quote.expiresAt < new Date()) throw new CheckoutError("This quote has expired. Please contact us for a new one.");
    if (quote.order && quote.order.status !== "CANCELLED") throw new CheckoutError("This quote already has an order.");
    if (quote.order) await tx.order.update({ where: { id: quote.order.id }, data: { customQuoteId: null } });

    const zones = await tx.shippingZone.findMany({ where: { active: true }, include: { methods: { include: { rates: true } } } });
    const zone = findZone(zones, input.shipping.country);
    const zi = zone ? toZoneInput(zone) : null;
    const priceBase = toCents(quote.price);
    const shipBase = toCents(quote.shippingCost);
    const taxable = priceBase + shipBase;
    const taxBase = zi && zi.taxRate > 0 ? (zi.taxInclusive ? taxable - Math.round(taxable / (1 + zi.taxRate / 100)) : percentOf(taxable, zi.taxRate)) : 0;
    const totalBase = taxable + (zi?.taxInclusive ? 0 : taxBase);
    const price = convertCents(priceBase, rate);
    const ship = convertCents(shipBase, rate);
    const tax = convertCents(taxBase, rate);
    const total = price + ship + (zi?.taxInclusive ? 0 : tax);

    const number = `TTR-${await nextSequence(tx, "order", 100001)}`;
    const created = await tx.order.create({
      data: {
        number,
        userId: params.userId,
        email,
        phone: input.phone,
        currency,
        exchangeRate: rate.toString(),
        baseCurrency: base,
        subtotal: fromCents(price),
        shippingTotal: fromCents(ship),
        taxTotal: fromCents(tax),
        total: fromCents(total),
        subtotalBase: fromCents(priceBase),
        shippingTotalBase: fromCents(shipBase),
        taxTotalBase: fromCents(taxBase),
        totalBase: fromCents(totalBase),
        taxInclusive: zi?.taxInclusive ?? false,
        shippingMethodName: "Custom quote shipping",
        shippingCountry: input.shipping.country.toUpperCase(),
        dutiesPolicy: zone?.dutiesPolicy ?? "BUYER_PAYS",
        dutiesNote: zone?.dutiesNote ?? null,
        customerNote: input.customerNote || null,
        accessToken: randomBytes(24).toString("base64url"),
        idempotencyKey: input.idempotencyKey,
        reservationExpiresAt: new Date(Date.now() + settings.pendingOrderTtlMin * 60_000),
        customQuoteId: quote.id,
        paymentProvider: input.provider,
        items: {
          create: {
            productName: quote.title,
            variantName: `Custom quote ${quote.number}`,
            sku: quote.number,
            attributes: { description: quote.description },
            quantity: 1,
            unitPrice: fromCents(price),
            lineTotal: fromCents(price),
            lineTotalBase: fromCents(priceBase),
            productionDays: quote.productionDays,
            madeToOrder: true,
          },
        },
        addresses: {
          create: [
            { type: "SHIPPING", ...addressData(input.shipping) },
            { type: "BILLING", ...addressData(input.billingSameAsShipping || !input.billing ? input.shipping : input.billing) },
          ],
        },
        statusHistory: { create: { status: "PENDING_PAYMENT", note: `Order created from custom quote ${quote.number}` } },
      },
    });
    await tx.customQuote.update({ where: { id: quote.id }, data: { status: "ACCEPTED", acceptedAt: new Date() } });
    await tx.customRugInquiry.update({ where: { id: quote.inquiryId }, data: { status: "APPROVED" } });
    return created;
  });
  return { order, created: true };
}

export { orderTrackingUrl, OrderError };
