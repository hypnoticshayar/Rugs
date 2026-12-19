import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatAmount } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { availableProviders } from "@/lib/checkout";
import { COUNTRIES } from "@/lib/countries";
import { getCurrencyContext } from "@/lib/currency";
import { getCurrentUser } from "@/lib/session";
import { QuoteCheckout } from "@/components/store/quote-checkout";

export const metadata: Metadata = { title: "Your custom rug quote", robots: { index: false } };

export default async function QuotePage({ params }: PageProps<"/quote/[token]">) {
  const { token } = await params;
  const quote = await db.customQuote.findUnique({ where: { token }, include: { inquiry: true, order: true } });
  if (!quote || quote.status === "DRAFT" || quote.status === "CANCELLED") notFound();
  const [ctx, user] = await Promise.all([getCurrencyContext(), getCurrentUser()]);
  const expired = quote.expiresAt < new Date();
  const paid = quote.status === "PAID";
  return (
    <div className="container-page grid gap-12 py-16 lg:grid-cols-[1fr_1.2fr]">
      <div>
        <p className="eyebrow mb-3">Quote {quote.number} · request {quote.inquiry.number}</p>
        <h1 className="text-4xl">{quote.title}</h1>
        <p className="mt-6 text-[15px] leading-7 whitespace-pre-line text-foreground/80">{quote.description}</p>
        <dl className="mt-8 space-y-2 border-t border-border pt-6 text-sm">
          <div className="flex justify-between"><dt>Rug</dt><dd>{formatAmount(quote.price, ctx.base)}</dd></div>
          <div className="flex justify-between"><dt>Shipping</dt><dd>{formatAmount(quote.shippingCost, ctx.base)}</dd></div>
          <div className="flex justify-between"><dt>Production time</dt><dd>About {quote.productionDays} days</dd></div>
          <div className="flex justify-between"><dt>Valid until</dt><dd>{formatDate(quote.expiresAt)}</dd></div>
        </dl>
        <p className="mt-4 text-xs text-muted-foreground">Taxes, if applicable to your country, are calculated at payment. International import duties are generally payable by the recipient.</p>
      </div>
      <div>
        {paid ? (
          <p className="border border-border bg-card p-8 font-display text-2xl">This quote has been paid — thank you! We&apos;ll keep you updated by email.</p>
        ) : expired ? (
          <p className="border border-border bg-card p-8 text-sm">This quote expired on {formatDate(quote.expiresAt)}. Please contact us for an updated quotation.</p>
        ) : (
          <QuoteCheckout
            token={quote.token}
            countries={COUNTRIES}
            providers={availableProviders()}
            currencies={ctx.available.map((c) => c.code)}
            currency={ctx.code}
            defaults={{ email: user?.email ?? quote.inquiry.email, phone: quote.inquiry.phone ?? "", fullName: quote.inquiry.fullName, country: quote.inquiry.country }}
          />
        )}
      </div>
    </div>
  );
}
