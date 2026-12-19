import type { Metadata } from "next";
import { db } from "@/lib/db";
import { findAccessibleOrder } from "@/lib/order-access";
import { rateLimit } from "@/lib/rate-limit";
import { loadOrderForCustomer, OrderDetail } from "@/components/store/order-detail";
import { PageIntro } from "@/components/store/catalog-view";

export const metadata: Metadata = { title: "Track My Order", description: "Track your TrueTuftedRugs order status and shipment." };

export default async function TrackOrderPage({ searchParams }: PageProps<"/track-order">) {
  const sp = await searchParams;
  const number = typeof sp.order === "string" ? sp.order.trim().toUpperCase() : "";
  const token = typeof sp.token === "string" ? sp.token : null;
  const email = typeof sp.email === "string" ? sp.email.trim().toLowerCase() : "";
  let error: string | null = null;
  let orderId: string | null = null;

  if (number) {
    const viaToken = await findAccessibleOrder(number, token);
    if (viaToken) orderId = viaToken.id;
    else if (email) {
      const rl = await rateLimit("track-order", 10, 600);
      if (!rl.ok) error = "Too many attempts. Please try again in a few minutes.";
      else {
        const o = await db.order.findFirst({ where: { number, email } });
        if (o) orderId = o.id;
        else error = "We couldn't find an order with that number and email address.";
      }
    } else error = "Please enter the email address used for the order.";
  }
  const order = orderId ? await loadOrderForCustomer(orderId) : null;

  return (
    <>
      <PageIntro eyebrow="Help" title={order ? `Order ${order.number}` : "Track my order"} description={order ? null : "Enter your order number and the email address you used at checkout."} />
      <div className="container-page pb-16">
        {order ? (
          <OrderDetail order={order} />
        ) : (
          <form className="max-w-md space-y-4" method="get">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="order" className="text-xs text-muted-foreground">Order number</label>
              <input id="order" name="order" required defaultValue={number} placeholder="TTR-100001" className="h-11 border border-input bg-card px-3 text-sm uppercase" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="text-xs text-muted-foreground">Email address</label>
              <input id="email" name="email" type="email" required defaultValue={email} className="h-11 border border-input bg-card px-3 text-sm" />
            </div>
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            <button type="submit" className="h-12 w-full bg-foreground text-xs tracking-[0.2em] text-background uppercase">Track order</button>
          </form>
        )}
      </div>
    </>
  );
}
