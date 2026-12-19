import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCartQuote } from "@/lib/cart";
import { getCurrencyContext } from "@/lib/currency";
import { quoteView } from "@/lib/quote-view";
import { availableProviders } from "@/lib/checkout";
import { COUNTRIES } from "@/lib/countries";
import { getCurrentUser } from "@/lib/session";
import { CheckoutForm } from "@/components/store/checkout-form";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function CheckoutPage({ searchParams }: PageProps<"/checkout">) {
  const sp = await searchParams;
  const method = typeof sp.method === "string" ? sp.method : null;
  const [{ quote }, ctx, user] = await Promise.all([getCartQuote({ shippingMethodId: method }), getCurrencyContext(), getCurrentUser()]);
  if (quote.lines.length === 0) redirect("/cart");
  const view = quoteView(quote, ctx);
  const addresses = user ? await db.address.findMany({ where: { userId: user.id }, orderBy: [{ isDefaultShipping: "desc" }, { createdAt: "desc" }] }) : [];
  return (
    <div className="container-page py-12 lg:py-16">
      <h1 className="text-4xl sm:text-5xl">Checkout</h1>
      <CheckoutForm
        view={view}
        countries={COUNTRIES}
        providers={availableProviders()}
        currencies={ctx.available.map((c) => c.code)}
        user={user ? { email: user.email, name: user.name, phone: user.phone } : null}
        addresses={addresses.map((a) => ({ id: a.id, label: a.label, fullName: a.fullName, company: a.company ?? "", line1: a.line1, line2: a.line2 ?? "", city: a.city, state: a.state ?? "", postalCode: a.postalCode ?? "", country: a.country, phone: a.phone ?? "" }))}
      />
    </div>
  );
}
