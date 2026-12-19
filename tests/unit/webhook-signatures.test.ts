import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyRazorpayCheckoutSignature, verifyRazorpayWebhookSignature } from "@/lib/payments/razorpay";

describe("Razorpay signature verification", () => {
  const secret = "test_secret_123";
  it("accepts a valid checkout signature and rejects tampering", () => {
    const sig = createHmac("sha256", secret).update("order_1|pay_1").digest("hex");
    expect(verifyRazorpayCheckoutSignature("order_1", "pay_1", sig, secret)).toBe(true);
    expect(verifyRazorpayCheckoutSignature("order_1", "pay_2", sig, secret)).toBe(false);
    expect(verifyRazorpayCheckoutSignature("order_1", "pay_1", "deadbeef", secret)).toBe(false);
  });
  it("verifies webhook bodies byte-for-byte", () => {
    const body = JSON.stringify({ event: "payment.captured", payload: {} });
    const sig = createHmac("sha256", secret).update(body).digest("hex");
    expect(verifyRazorpayWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(`${body} `, sig, secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(body, null, secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(body, sig, undefined)).toBe(false);
  });
});
