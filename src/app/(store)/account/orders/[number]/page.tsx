import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { loadOrderForCustomer, OrderDetail } from "@/components/store/order-detail";

export const metadata: Metadata = { title: "Order details", robots: { index: false } };

export default async function AccountOrderPage({ params }: PageProps<"/account/orders/[number]">) {
  const { number } = await params;
  const user = await requireUser(`/account/orders/${number}`);
  // Ownership check: customers can only open their own orders.
  const ref = await db.order.findFirst({ where: { number: decodeURIComponent(number), userId: user.id }, select: { id: true, status: true, accessToken: true, number: true } });
  if (!ref) notFound();
  const order = (await loadOrderForCustomer(ref.id))!;
  return (
    <div>
      <Link href="/account/orders" className="text-xs underline underline-offset-4">← All orders</Link>
      <h1 className="mt-4 mb-8 text-4xl">Order {order.number}</h1>
      {order.status === "PENDING_PAYMENT" && (
        <p className="mb-8 border border-brand-soft p-4 text-sm">
          Payment for this order is not complete.{" "}
          <Link href={`/checkout/pay/${order.number}?token=${encodeURIComponent(ref.accessToken)}`} className="underline">Complete payment</Link>
        </p>
      )}
      <OrderDetail order={order} />
    </div>
  );
}
