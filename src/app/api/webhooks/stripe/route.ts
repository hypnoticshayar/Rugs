import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { constructStripeEvent } from "@/lib/payments/stripe";
import { confirmPayment, failPayment, settleRefund } from "@/lib/orders";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const raw = await request.text();
  let event: Stripe.Event;
  try {
    event = constructStripeEvent(raw, request.headers.get("stripe-signature"));
  } catch {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  const seen = await db.webhookEvent.findUnique({ where: { provider_eventId: { provider: "STRIPE", eventId: event.id } } });
  if (seen) return NextResponse.json({ ok: true, duplicate: true });

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object;
        if (session.payment_status === "paid" && session.amount_total != null && session.currency) {
          await confirmPayment({
            provider: "STRIPE",
            providerOrderId: session.id,
            providerPaymentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? session.id,
            amountMinor: session.amount_total,
            currency: session.currency.toUpperCase(),
            method: session.payment_method_types?.[0] ?? null,
            raw: { event: event.type, sessionId: session.id },
          });
        }
        break;
      }
      case "checkout.session.async_payment_failed":
      case "checkout.session.expired": {
        const session = event.data.object;
        await failPayment("STRIPE", session.id, event.type === "checkout.session.expired" ? "Checkout session expired" : "Payment failed");
        break;
      }
      case "refund.updated":
      case "refund.created": {
        const refund = event.data.object;
        if (refund.status === "succeeded") await settleRefund(refund.id, true);
        if (refund.status === "failed" || refund.status === "canceled") await settleRefund(refund.id, false);
        break;
      }
    }
    await db.webhookEvent.create({ data: { provider: "STRIPE", eventId: event.id, type: event.type } }).catch(() => undefined);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[webhook:stripe]", err);
    return NextResponse.json({ error: "processing failed" }, { status: 500 });
  }
}
