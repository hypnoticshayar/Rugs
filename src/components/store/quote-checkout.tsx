"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AddressForm, Field, type AddressFields } from "@/components/store/checkout-form";
import { placeQuoteOrder } from "@/app/actions/checkout";
import { launchPayment } from "@/components/store/payment-launcher";
import { setCurrency } from "@/app/actions/preferences";
import type { Country } from "@/lib/countries";

export function QuoteCheckout({ token, countries, providers, currencies, currency, defaults }: {
  token: string; countries: Country[]; providers: ("RAZORPAY" | "STRIPE")[]; currencies: string[]; currency: string;
  defaults: { email: string; phone: string; fullName: string; country: string };
}) {
  const router = useRouter();
  const [email, setEmail] = useState(defaults.email);
  const [phone, setPhone] = useState(defaults.phone);
  const [address, setAddress] = useState<AddressFields>({ fullName: defaults.fullName, company: "", line1: "", line2: "", city: "", state: "", postalCode: "", country: defaults.country, phone: "" });
  const [provider, setProvider] = useState(providers[0]);
  const [accept, setAccept] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const key = useMemo(() => crypto.randomUUID(), []);

  return (
    <form className="space-y-6 border border-border bg-card p-6" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const res = await placeQuoteOrder(token, { idempotencyKey: `quote-${key}`, email, phone, shipping: address, billingSameAsShipping: true, currency, provider, acceptDuties: accept });
        if (!res.ok) { setErrors(res.fieldErrors ?? {}); return void toast.error(res.error); }
        const { launch, orderNumber, token: orderToken } = res.data!;
        await launchPayment(launch, { orderNumber, token: orderToken }, { onError: (m) => toast.error(m), onDismiss: () => router.push(`/checkout/pay/${orderNumber}?token=${encodeURIComponent(orderToken)}`) });
      });
    }}>
      <h2 className="font-display text-2xl">Accept &amp; pay</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email" name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <Field label="Phone (with country code)" name="phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} />
      </div>
      <AddressForm prefix="shipping" value={address} onChange={setAddress} countries={countries} errors={errors} />
      {currencies.length > 1 && (
        <label className="flex items-center gap-3 text-sm">Pay in
          <select value={currency} onChange={(e) => start(async () => { await setCurrency(e.target.value); router.refresh(); })} className="h-9 border border-input bg-card px-2">{currencies.map((c) => <option key={c}>{c}</option>)}</select>
        </label>
      )}
      {providers.length > 1 && (
        <div className="flex gap-2">{providers.map((p) => <button key={p} type="button" onClick={() => setProvider(p)} className={`border px-3 py-2 text-sm ${p === provider ? "border-foreground" : "border-border"}`}>{p === "RAZORPAY" ? "Card / UPI" : "Card (Stripe)"}</button>)}</div>
      )}
      <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-0.5 accent-[var(--brand)]" /> I accept this quotation, the terms, and understand that import duties and taxes may be payable on delivery.</label>
      <Button type="submit" disabled={pending || !accept || !providers.length} className="h-12 w-full rounded-none text-xs tracking-[0.2em] uppercase">{pending ? <Loader2 className="animate-spin" /> : <><Lock className="size-3.5" /> Accept quote &amp; pay</>}</Button>
      {!providers.length && <p className="text-xs text-destructive">Online payments are not configured yet. Please contact us.</p>}
    </form>
  );
}
