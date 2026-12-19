"use client";

import type { PaymentLaunch } from "@/lib/checkout";
import { verifyRazorpayPayment } from "@/app/actions/checkout";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void; on: (event: string, cb: (r: unknown) => void) => void };
  }
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load the payment window. Check your connection and try again."));
    document.body.appendChild(s);
  });
}

/** Opens the provider's hosted/tokenised payment UI. Card data never touches our servers. */
export async function launchPayment(
  launch: PaymentLaunch,
  ctx: { orderNumber: string; token: string },
  handlers: { onError: (msg: string) => void; onDismiss: () => void },
) {
  if (launch.provider === "STRIPE") {
    window.location.href = launch.url;
    return;
  }
  await loadRazorpay();
  const rzp = new window.Razorpay!({
    key: launch.keyId,
    order_id: launch.razorpayOrderId,
    amount: launch.amount,
    currency: launch.currency,
    name: "TrueTuftedRugs",
    description: `Order ${launch.orderNumber}`,
    prefill: { name: launch.name, email: launch.email, contact: launch.phone ?? undefined },
    theme: { color: "#0b7470" },
    modal: { ondismiss: handlers.onDismiss },
    handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
      const res = await verifyRazorpayPayment({ orderNumber: ctx.orderNumber, token: ctx.token, ...response });
      if (!res.ok) handlers.onError(res.error);
      // Either way go to the order status page: it shows the server-verified state.
      window.location.href = launch.successUrl;
    },
  });
  rzp.on("payment.failed", (r: unknown) => {
    const desc = (r as { error?: { description?: string } }).error?.description;
    handlers.onError(desc ?? "Payment failed. Please try again or use another card.");
  });
  rzp.open();
}
