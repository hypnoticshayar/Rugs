import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { findAccessibleOrder } from "@/lib/order-access";
import { availableProviders } from "@/lib/checkout";
import { formatAmount } from "@/lib/money";
import { formatDateTime } from "@/lib/utils";
import { RetryPayment } from "@/components/store/retry-payment";

export const metadata: Metadata = { title: "Complete payment", robots: { index: false } };

export default async function PayPage({ params, searchParams }: PageProps<"/checkout/pay/[number]">) {
  const { number } = await params;
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : null;
  const order = await findAccessibleOrder(decodeURIComponent(number), token);
  if (!order) notFound();
  if (order.status !== "PENDING_PAYMENT") redirect(`/checkout/success?order=${encodeURIComponent(order.number)}&token=${encodeURIComponent(order.accessToken)}`);
  return (
    <div className="container-page max-w-xl py-20 text-center">
      <p className="eyebrow mb-4">Order {order.number}</p>
      <h1 className="text-4xl">Complete your payment</h1>
      {sp.cancelled && <p className="mt-4 text-sm text-muted-foreground">Payment was cancelled — you have not been charged.</p>}
      <p className="mt-4 text-sm text-muted-foreground">
        Your rugs are reserved until {order.reservationExpiresAt ? formatDateTime(order.reservationExpiresAt) : "shortly"}. Amount due: <strong className="text-foreground">{formatAmount(order.total, order.currency)}</strong>
      </p>
      <RetryPayment number={order.number} token={order.accessToken} providers={availableProviders()} preferred={order.paymentProvider} />
    </div>
  );
}
