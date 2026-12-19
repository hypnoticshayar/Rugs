import "server-only";
import Stripe from "stripe";

let client: Stripe | null = null;

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function getStripe(): Stripe {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("Stripe is not configured");
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY);
  return client;
}

export async function createStripeCheckoutSession(input: {
  orderId: string;
  orderNumber: string;
  amount: number; // minor units
  currency: string;
  email: string;
  successUrl: string;
  cancelUrl: string;
  idempotencyKey: string;
}) {
  const stripe = getStripe();
  return stripe.checkout.sessions.create(
    {
      mode: "payment",
      customer_email: input.email,
      client_reference_id: input.orderId,
      metadata: { orderId: input.orderId, orderNumber: input.orderNumber },
      payment_intent_data: { metadata: { orderId: input.orderId, orderNumber: input.orderNumber } },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: input.currency.toLowerCase(),
            unit_amount: input.amount,
            product_data: { name: `TrueTuftedRugs order ${input.orderNumber}` },
          },
        },
      ],
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
    },
    { idempotencyKey: input.idempotencyKey },
  );
}

export function constructStripeEvent(rawBody: string, signature: string | null): Stripe.Event {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !signature) throw new Error("Missing Stripe webhook secret or signature");
  return getStripe().webhooks.constructEvent(rawBody, signature, secret);
}

export function refundStripePayment(paymentIntentId: string, amount: number, idempotencyKey: string) {
  return getStripe().refunds.create({ payment_intent: paymentIntentId, amount }, { idempotencyKey });
}
