import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyRazorpayWebhookSignature } from "@/lib/payments/razorpay";
import { confirmPayment, failPayment, settleRefund } from "@/lib/orders";

export const runtime = "nodejs";

interface RazorpayWebhook {
  event: string;
  payload: {
    payment?: { entity: { id: string; order_id: string; amount: number; currency: string; status: string; method?: string; error_description?: string } };
    refund?: { entity: { id: string; payment_id: string; status: string } };
  };
}

export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature");
  if (!verifyRazorpayWebhookSignature(raw, signature)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }
  const eventId = request.headers.get("x-razorpay-event-id");
  const body = JSON.parse(raw) as RazorpayWebhook;

  if (eventId) {
    const seen = await db.webhookEvent.findUnique({ where: { provider_eventId: { provider: "RAZORPAY", eventId } } });
    if (seen) return NextResponse.json({ ok: true, duplicate: true });
  }

  try {
    const payment = body.payload.payment?.entity;
    switch (body.event) {
      case "payment.captured":
      case "order.paid":
        if (payment && payment.status === "captured") {
          await confirmPayment({
            provider: "RAZORPAY",
            providerOrderId: payment.order_id,
            providerPaymentId: payment.id,
            amountMinor: payment.amount,
            currency: payment.currency,
            method: payment.method,
            raw: { event: body.event, paymentId: payment.id, method: payment.method ?? null },
          });
        }
        break;
      case "payment.failed":
        if (payment) await failPayment("RAZORPAY", payment.order_id, payment.error_description ?? "Payment failed", { paymentId: payment.id });
        break;
      case "refund.processed":
        if (body.payload.refund) await settleRefund(body.payload.refund.entity.id, true);
        break;
      case "refund.failed":
        if (body.payload.refund) await settleRefund(body.payload.refund.entity.id, false);
        break;
    }
    if (eventId) {
      await db.webhookEvent.create({ data: { provider: "RAZORPAY", eventId, type: body.event } }).catch(() => undefined);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[webhook:razorpay]", err);
    // Non-2xx makes Razorpay retry, which is safe because processing is idempotent.
    return NextResponse.json({ error: "processing failed" }, { status: 500 });
  }
}
