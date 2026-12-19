import { describe, expect, it } from "vitest";
import { checkTransition, isPaid } from "@/lib/order-status";

describe("order status transitions", () => {
  it("allows fulfilment steps on paid orders", () => {
    expect(checkTransition("PAYMENT_CONFIRMED", "IN_PRODUCTION", "PAID")).toBeNull();
    expect(checkTransition("IN_PRODUCTION", "SHIPPED", "PAID")).toBeNull();
  });
  it("blocks fulfilment of unpaid orders but allows cancel/hold", () => {
    expect(checkTransition("PENDING_PAYMENT", "PROCESSING", "PENDING")).toBe("NOT_PAID");
    expect(checkTransition("PENDING_PAYMENT", "CANCELLED", "PENDING")).toBeNull();
    expect(checkTransition("PENDING_PAYMENT", "ON_HOLD", "FAILED")).toBeNull();
  });
  it("never lets staff set system-only statuses", () => {
    expect(checkTransition("PROCESSING", "REFUNDED", "PAID")).toBe("SYSTEM_ONLY");
    expect(checkTransition("PROCESSING", "PENDING_PAYMENT", "PAID")).toBe("SYSTEM_ONLY");
  });
  it("keeps closed orders closed", () => {
    expect(checkTransition("CANCELLED", "PROCESSING", "PAID")).toBe("TERMINAL");
    expect(checkTransition("REFUNDED", "SHIPPED", "REFUNDED")).toBe("TERMINAL");
  });
  it("only records returns for shipped orders", () => {
    expect(checkTransition("PROCESSING", "RETURN_REQUESTED", "PAID")).toBe("NOT_SHIPPED");
    expect(checkTransition("DELIVERED", "RETURN_REQUESTED", "PAID")).toBeNull();
  });
  it("treats partially refunded orders as paid", () => {
    expect(isPaid("PARTIALLY_REFUNDED")).toBe(true);
    expect(isPaid("REFUNDED")).toBe(false);
  });
});
