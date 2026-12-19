import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock } from "lucide-react";
import { findAccessibleOrder } from "@/lib/order-access";
import { loadOrderForCustomer, OrderDetail } from "@/components/store/order-detail";
import { AutoRefresh } from "@/components/shared/auto-refresh";

export const metadata: Metadata = { title: "Order status", robots: { index: false } };

export default async function SuccessPage({ searchParams }: PageProps<"/checkout/success">) {
  const sp = await searchParams;
  const number = typeof sp.order === "string" ? sp.order : "";
  const token = typeof sp.token === "string" ? sp.token : null;
  const access = await findAccessibleOrder(number, token);
  if (!access) notFound();
  const order = (await loadOrderForCustomer(access.id))!;
  const paid = order.paymentStatus === "PAID" || order.paymentStatus === "PARTIALLY_REFUNDED" || order.paymentStatus === "REFUNDED";
  return (
    <div className="container-page py-16">
      <div className="mx-auto mb-14 max-w-2xl text-center">
        {paid ? <CheckCircle2 className="mx-auto size-10 text-success" strokeWidth={1.25} /> : <Clock className="mx-auto size-10 text-brand" strokeWidth={1.25} />}
        <h1 className="mt-6 text-4xl sm:text-5xl">{paid ? "Thank you for your order" : order.status === "CANCELLED" ? "This order was cancelled" : "Confirming your payment…"}</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          Order <strong className="text-foreground">{order.number}</strong>.{" "}
          {paid
            ? `A confirmation has been sent to ${order.email}.`
            : order.status === "CANCELLED"
              ? "Payment wasn't completed in time. You have not been charged."
              : "We're waiting for confirmation from the payment provider. This page updates automatically."}
        </p>
        {!paid && order.status === "PENDING_PAYMENT" && (
          <>
            <AutoRefresh seconds={4} />
            <Link href={`/checkout/pay/${encodeURIComponent(order.number)}?token=${encodeURIComponent(order.accessToken)}`} className="mt-6 inline-block text-sm underline underline-offset-4">
              Payment didn&apos;t go through? Try again
            </Link>
          </>
        )}
      </div>
      <OrderDetail order={order} />
    </div>
  );
}
