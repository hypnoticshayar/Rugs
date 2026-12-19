/**
 * Integration tests against a real PostgreSQL database (DATABASE_URL).
 * They create their own product, coupon and orders with a unique prefix and delete
 * them afterwards. Point DATABASE_URL at a disposable database in CI.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { buildQuote } from "@/lib/cart";
import { createOrder, CheckoutError, type CheckoutInput } from "@/lib/checkout";
import { confirmPayment, expirePendingOrders, OrderError } from "@/lib/orders";
import { toCents } from "@/lib/money";
import { refreshProductAggregates } from "@/lib/catalog";

const run = process.env.DATABASE_URL ? describe : describe.skip;
const TAG = `itest-${Date.now()}`;
let variantId = "";
let productId = "";
let couponId = "";
let shippingMethodId = "";

function input(overrides: Partial<CheckoutInput> = {}): CheckoutInput {
  return {
    idempotencyKey: randomUUID(),
    email: `${TAG}@example.com`,
    phone: "+1 555 0100",
    shipping: { fullName: "Test Buyer", line1: "1 Test Street", city: "Austin", state: "TX", postalCode: "73301", country: "US", company: "", line2: "", phone: "" },
    billingSameAsShipping: true,
    shippingMethodId,
    currency: "USD",
    provider: "RAZORPAY",
    acceptDuties: true,
    ...overrides,
  };
}

async function addPayment(orderId: string, amount: string) {
  const providerOrderId = `order_${TAG}_${randomUUID().slice(0, 8)}`;
  await db.payment.create({ data: { orderId, provider: "RAZORPAY", providerOrderId, amount, currency: "USD" } });
  return providerOrderId;
}

const inventory = () => db.inventory.findUniqueOrThrow({ where: { variantId } });

run("checkout → payment → inventory (integration)", () => {
  beforeAll(async () => {
    const product = await db.product.create({
      data: {
        title: `Integration Rug ${TAG}`,
        slug: TAG,
        sku: TAG.toUpperCase(),
        status: "ACTIVE",
        availability: "READY_TO_SHIP",
        weightKg: "5",
        productionDays: 2,
        variants: { create: { sku: `${TAG}-V`.toUpperCase(), name: "5x8 ft", price: "500.00", inventory: { create: { quantity: 3, trackInventory: true } } } },
      },
      include: { variants: true },
    });
    productId = product.id;
    variantId = product.variants[0].id;
    await refreshProductAggregates(productId);
    const coupon = await db.coupon.create({ data: { code: `${TAG}-ONCE`.toUpperCase(), type: "PERCENTAGE", value: "10", usageLimit: 1, perCustomerLimit: null } });
    couponId = coupon.id;
    const quote = await buildQuote({ items: [{ variantId, quantity: 1 }], country: "US", shippingMethodId: null, couponCode: null, customer: { userId: null, email: null } });
    expect(quote.shippingOptions.length).toBeGreaterThan(0);
    shippingMethodId = quote.shippingOptions[0].methodId;
  });

  afterAll(async () => {
    const orders = await db.order.findMany({ where: { email: `${TAG}@example.com` }, select: { id: true } });
    const ids = orders.map((o) => o.id);
    await db.adminNotification.deleteMany({ where: { OR: ids.map((id) => ({ link: { contains: id } })) } });
    await db.adminNotification.deleteMany({ where: { link: { contains: TAG.toUpperCase() } } });
    await db.order.deleteMany({ where: { id: { in: ids } } });
    await db.coupon.deleteMany({ where: { id: couponId } });
    await db.product.deleteMany({ where: { id: productId } });
  });

  it("prices the order on the server and reserves stock", async () => {
    const { order, created } = await createOrder({ input: input(), items: [{ variantId, quantity: 2 }], couponCode: null, userId: null, cartId: null });
    expect(created).toBe(true);
    expect(order.status).toBe("PENDING_PAYMENT");
    expect(order.paymentStatus).toBe("PENDING");
    expect(toCents(order.subtotal)).toBe(100000);
    expect(order.inventoryState).toBe("RESERVED");
    const inv = await inventory();
    expect(inv.quantity).toBe(3);
    expect(inv.reserved).toBe(2);
  });

  it("returns the same order for a repeated idempotency key", async () => {
    const i = input();
    const a = await createOrder({ input: i, items: [{ variantId, quantity: 1 }], couponCode: null, userId: null, cartId: null });
    const b = await createOrder({ input: i, items: [{ variantId, quantity: 1 }], couponCode: null, userId: null, cartId: null });
    expect(b.created).toBe(false);
    expect(b.order.id).toBe(a.order.id);
    expect((await inventory()).reserved).toBe(3);
  });

  it("refuses to oversell reserved stock", async () => {
    await expect(createOrder({ input: input(), items: [{ variantId, quantity: 1 }], couponCode: null, userId: null, cartId: null })).rejects.toBeInstanceOf(CheckoutError);
  });

  it("rejects a checkout whose expected total no longer matches", async () => {
    await db.inventory.update({ where: { variantId }, data: { quantity: { increment: 5 } } });
    await expect(
      createOrder({ input: input(), items: [{ variantId, quantity: 1 }], couponCode: null, userId: null, cartId: null, expectedTotal: 1 }),
    ).rejects.toThrow(/changed/);
  });

  it("rejects a payment whose amount differs from the order total", async () => {
    const { order } = await createOrder({ input: input(), items: [{ variantId, quantity: 1 }], couponCode: null, userId: null, cartId: null });
    const pid = await addPayment(order.id, order.total.toString());
    await expect(confirmPayment({ provider: "RAZORPAY", providerOrderId: pid, providerPaymentId: `pay_${randomUUID()}`, amountMinor: toCents(order.total) - 100, currency: "USD" })).rejects.toBeInstanceOf(OrderError);
    const after = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(after.paymentStatus).toBe("PENDING");
  });

  it("confirms a payment exactly once and commits the reservation", async () => {
    const before = await inventory();
    const { order } = await createOrder({ input: input(), items: [{ variantId, quantity: 1 }], couponCode: null, userId: null, cartId: null });
    const pid = await addPayment(order.id, order.total.toString());
    const payload = { provider: "RAZORPAY" as const, providerOrderId: pid, providerPaymentId: `pay_${randomUUID()}`, amountMinor: toCents(order.total), currency: "USD" };
    const [first, second] = await Promise.all([confirmPayment(payload), confirmPayment(payload)]);
    expect([first.status, second.status].sort()).toEqual(["already_paid", "confirmed"]);
    const third = await confirmPayment(payload);
    expect(third.status).toBe("already_paid");
    const paid = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(paid.paymentStatus).toBe("PAID");
    expect(paid.status).toBe("PAYMENT_CONFIRMED");
    expect(paid.inventoryState).toBe("COMMITTED");
    const after = await inventory();
    expect(after.quantity).toBe(before.quantity - 1);
    expect(after.reserved).toBe(before.reserved);
  });

  it("expires unpaid orders and releases their stock and coupon use", async () => {
    const { order } = await createOrder({ input: input(), items: [{ variantId, quantity: 1 }], couponCode: `${TAG}-ONCE`.toUpperCase(), userId: null, cartId: null });
    expect(order.couponCode).toBe(`${TAG}-ONCE`.toUpperCase());
    expect((await db.coupon.findUniqueOrThrow({ where: { id: couponId } })).usedCount).toBe(1);
    // The single-use coupon cannot be used again while the first order holds it.
    await expect(createOrder({ input: input(), items: [{ variantId, quantity: 1 }], couponCode: `${TAG}-ONCE`.toUpperCase(), userId: null, cartId: null })).rejects.toThrow();

    const reservedBefore = (await inventory()).reserved;
    await db.order.update({ where: { id: order.id }, data: { reservationExpiresAt: new Date(Date.now() - 1000) } });
    expect(await expirePendingOrders()).toBeGreaterThanOrEqual(1);
    const expired = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(expired.status).toBe("CANCELLED");
    expect(expired.inventoryState).toBe("RELEASED");
    expect((await inventory()).reserved).toBe(reservedBefore - 1);
    expect((await db.coupon.findUniqueOrThrow({ where: { id: couponId } })).usedCount).toBe(0);
    // Running expiry again changes nothing.
    await expirePendingOrders();
    expect((await inventory()).reserved).toBe(reservedBefore - 1);
  });

  it("stores the charged currency and exchange rate on the order", async () => {
    const rate = await db.currencyRate.findUnique({ where: { code: "EUR" } });
    if (!rate?.enabled) return;
    const { order } = await createOrder({ input: input({ currency: "EUR" }), items: [{ variantId, quantity: 1 }], couponCode: null, userId: null, cartId: null });
    expect(order.currency).toBe("EUR");
    expect(Number(order.exchangeRate)).toBeCloseTo(Number(rate.rate), 6);
    expect(toCents(order.totalBase)).toBeGreaterThan(0);
    // Changing the rate later never alters the stored order.
    await db.currencyRate.update({ where: { code: "EUR" }, data: { rate: (Number(rate.rate) * 2).toFixed(8) } });
    const again = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(again.total.toString()).toBe(order.total.toString());
    await db.currencyRate.update({ where: { code: "EUR" }, data: { rate: rate.rate } });
  });
});
