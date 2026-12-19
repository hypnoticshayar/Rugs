"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RugImage } from "@/components/store/rug-image";
import { CouponForm, SummaryRows } from "@/components/store/cart-client";
import { launchPayment } from "@/components/store/payment-launcher";
import { placeOrder } from "@/app/actions/checkout";
import { setShippingCountry } from "@/app/actions/cart";
import { setCurrency } from "@/app/actions/preferences";
import type { QuoteView } from "@/lib/quote-view";
import type { Country } from "@/lib/countries";
import { cn } from "@/lib/utils";

export type AddressFields = {
  fullName: string;
  company: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
};

const empty = (country = ""): AddressFields => ({ fullName: "", company: "", line1: "", line2: "", city: "", state: "", postalCode: "", country, phone: "" });

export function Field({
  label,
  error,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  const id = props.id ?? props.name;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
        {props.required && <span aria-hidden> *</span>}
      </label>
      <input id={id} aria-invalid={Boolean(error)} {...props} className="h-11 border border-input bg-card px-3 text-sm outline-none focus:border-foreground aria-invalid:border-destructive" />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function AddressForm({
  prefix,
  value,
  onChange,
  countries,
  errors,
  onCountryChange,
}: {
  prefix: string;
  value: AddressFields;
  onChange: (v: AddressFields) => void;
  countries: Country[];
  errors: Record<string, string>;
  onCountryChange?: (code: string) => void;
}) {
  const set = (k: keyof AddressFields) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [k]: e.target.value });
  const err = (k: string) => errors[`${prefix}.${k}`];
  const dial = countries.find((c) => c.code === value.country)?.dialCode;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <label htmlFor={`${prefix}-country`} className="text-xs text-muted-foreground">Country / region *</label>
        <select
          id={`${prefix}-country`}
          value={value.country}
          required
          onChange={(e) => {
            onChange({ ...value, country: e.target.value });
            onCountryChange?.(e.target.value);
          }}
          className="h-11 border border-input bg-card px-3 text-sm"
        >
          <option value="" disabled>Select a country</option>
          {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
        {err("country") && <p className="text-xs text-destructive">{err("country")}</p>}
      </div>
      <Field label="Full name" name={`${prefix}.fullName`} autoComplete="name" required value={value.fullName} onChange={set("fullName")} error={err("fullName")} className="sm:col-span-2" />
      <Field label="Company (optional)" name={`${prefix}.company`} autoComplete="organization" value={value.company} onChange={set("company")} className="sm:col-span-2" />
      <Field label="Address line 1" name={`${prefix}.line1`} autoComplete="address-line1" required value={value.line1} onChange={set("line1")} error={err("line1")} className="sm:col-span-2" />
      <Field label="Apartment, suite, etc. (optional)" name={`${prefix}.line2`} autoComplete="address-line2" value={value.line2} onChange={set("line2")} className="sm:col-span-2" />
      <Field label="City" name={`${prefix}.city`} autoComplete="address-level2" required value={value.city} onChange={set("city")} error={err("city")} />
      <Field label="State / province / region" name={`${prefix}.state`} autoComplete="address-level1" value={value.state} onChange={set("state")} />
      <Field label="Postal / ZIP code" name={`${prefix}.postalCode`} autoComplete="postal-code" value={value.postalCode} onChange={set("postalCode")} error={err("postalCode")} />
      <Field label={`Phone for delivery${dial ? ` (${dial})` : ""}`} name={`${prefix}.phone`} type="tel" autoComplete="tel" placeholder={dial ? `${dial} …` : "+"} value={value.phone} onChange={set("phone")} error={err("phone")} />
    </div>
  );
}

export function CheckoutForm({
  view,
  countries,
  providers,
  currencies,
  user,
  addresses,
}: {
  view: QuoteView;
  countries: Country[];
  providers: ("RAZORPAY" | "STRIPE")[];
  currencies: string[];
  user: { email: string; name: string; phone: string | null } | null;
  addresses: (AddressFields & { id: string; label: string | null })[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, start] = useTransition();
  const [recalc, startRecalc] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const initialAddress = addresses.find((a) => a.country === view.country) ?? addresses[0];
  const [shipping, setShipping] = useState<AddressFields>(initialAddress ? { ...initialAddress } : { ...empty(view.country ?? ""), fullName: user?.name ?? "" });
  const [billingSame, setBillingSame] = useState(true);
  const [billing, setBilling] = useState<AddressFields>(empty(view.country ?? ""));
  const [provider, setProvider] = useState(providers[0]);
  const [note, setNote] = useState("");
  const [saveAddress, setSaveAddress] = useState(Boolean(user) && addresses.length === 0);
  const [acceptDuties, setAcceptDuties] = useState(false);

  // A new idempotency key whenever what is being bought changes; the same key is reused for retries.
  const signature = `${view.totalMinor}|${view.currency}|${view.itemCount}|${view.selectedShippingId}|${view.country}`;
  const idempotencyKey = useMemo(() => `${crypto.randomUUID()}-${signature.length}`, [signature]);

  // Keep the server-side shipping country in sync with the address country.
  useEffect(() => {
    if (shipping.country && shipping.country !== view.country) {
      startRecalc(async () => {
        await setShippingCountry(shipping.country);
        router.refresh();
      });
    }
  }, [shipping.country, view.country, router]);

  const chooseMethod = (id: string) => {
    const sp = new URLSearchParams(search.toString());
    sp.set("method", id);
    startRecalc(() => router.replace(`${pathname}?${sp}`, { scroll: false }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!provider) return toast.error("Online payments are not configured yet.");
    setErrors({});
    start(async () => {
      const res = await placeOrder(
        {
          idempotencyKey,
          email,
          phone,
          shipping,
          billingSameAsShipping: billingSame,
          billing: billingSame ? undefined : billing,
          shippingMethodId: view.selectedShippingId ?? "",
          currency: view.currency,
          provider,
          customerNote: note || undefined,
          saveAddress,
          acceptDuties,
        },
        view.totalMinor,
      );
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
        if (/changed|sold out/i.test(res.error)) router.refresh();
        return;
      }
      const { launch, orderNumber, token } = res.data!;
      try {
        await launchPayment(launch, { orderNumber, token }, {
          onError: (msg) => toast.error(msg),
          onDismiss: () => {
            toast("Payment window closed. Your order is saved — you can complete payment any time in the next hour.");
            router.push(`/checkout/pay/${encodeURIComponent(orderNumber)}?token=${encodeURIComponent(token)}`);
          },
        });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not open payment window.");
      }
    });
  };

  const dutiesText =
    view.dutiesPolicy === "INCLUDED"
      ? "Import duties and taxes are included in your total."
      : view.dutiesPolicy === "NOT_APPLICABLE"
        ? view.dutiesNote ?? "Domestic shipment — no import duties apply."
        : view.dutiesNote ?? "Import duties, taxes and customs fees are not included and are payable by the recipient on delivery.";
  const blocked = view.issues.length > 0 || !view.selectedShippingId;

  return (
    <form onSubmit={submit} className="mt-10 grid gap-12 lg:grid-cols-[1fr_420px]" noValidate>
      <div className="space-y-10">
        <section aria-labelledby="contact-h">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 id="contact-h" className="font-display text-2xl">Contact</h2>
            {!user && <Link href="/login?next=/checkout" className="text-xs underline underline-offset-4">Have an account? Sign in</Link>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
            <Field label="Phone (with country code)" name="phone" type="tel" autoComplete="tel" required placeholder="+1 555 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} />
          </div>
          {!user && <p className="mt-2 text-xs text-muted-foreground">You can check out as a guest. We&apos;ll email your order confirmation and tracking link.</p>}
        </section>

        <section aria-labelledby="ship-h">
          <h2 id="ship-h" className="mb-4 font-display text-2xl">Shipping address</h2>
          {addresses.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {addresses.map((a) => (
                <button key={a.id} type="button" onClick={() => setShipping({ ...a })} className="border border-border px-3 py-2 text-left text-xs hover:border-foreground">
                  <span className="font-medium">{a.label ?? a.fullName}</span>
                  <span className="block text-muted-foreground">{a.line1}, {a.city}, {a.country}</span>
                </button>
              ))}
            </div>
          )}
          <AddressForm prefix="shipping" value={shipping} onChange={setShipping} countries={countries} errors={errors} />
          {user && (
            <label className="mt-4 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} className="size-4 accent-[var(--brand)]" />
              Save this address to my account
            </label>
          )}
        </section>

        <section aria-labelledby="bill-h">
          <h2 id="bill-h" className="mb-4 font-display text-2xl">Billing address</h2>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={billingSame} onChange={(e) => setBillingSame(e.target.checked)} className="size-4 accent-[var(--brand)]" />
            Same as shipping address
          </label>
          {!billingSame && <div className="mt-4"><AddressForm prefix="billing" value={billing} onChange={setBilling} countries={countries} errors={errors} /></div>}
        </section>

        <section aria-labelledby="method-h" className={cn(recalc && "opacity-60")}>
          <h2 id="method-h" className="mb-4 font-display text-2xl">Shipping method</h2>
          {!view.country ? (
            <p className="text-sm text-muted-foreground">Select your country to see shipping options.</p>
          ) : view.shippingOptions.length === 0 ? (
            <p className="text-sm text-destructive">No shipping options are available for this destination. <Link href="/contact" className="underline">Contact us</Link> for a quote.</p>
          ) : (
            <div className="space-y-2" role="radiogroup">
              {view.shippingOptions.map((o) => (
                <label key={o.id} className={cn("flex cursor-pointer items-center gap-4 border p-4 text-sm", o.id === view.selectedShippingId ? "border-foreground" : "border-border")}>
                  <input type="radio" name="shippingMethod" checked={o.id === view.selectedShippingId} onChange={() => chooseMethod(o.id)} className="accent-[var(--brand)]" />
                  <span className="flex-1">
                    <span className="block font-medium">{o.name}</span>
                    <span className="text-xs text-muted-foreground">{o.carrier ? `${o.carrier} · ` : ""}{o.days}</span>
                  </span>
                  <span>{o.cost}</span>
                </label>
              ))}
              {view.estimate && <p className="pt-1 text-xs text-muted-foreground">Estimated delivery {view.estimate}, including production time. This is an estimate, not a guarantee — customs clearance can add time.</p>}
            </div>
          )}
        </section>

        <section aria-labelledby="pay-h">
          <h2 id="pay-h" className="mb-4 font-display text-2xl">Payment</h2>
          {currencies.length > 1 && (
            <label className="mb-4 flex items-center gap-3 text-sm">
              Pay in
              <select value={view.currency} onChange={(e) => startRecalc(async () => { await setCurrency(e.target.value); router.refresh(); })} className="h-9 border border-input bg-card px-2">
                {currencies.map((c) => <option key={c}>{c}</option>)}
              </select>
              <span className="text-xs text-muted-foreground">The amount charged is the total shown, fixed when you place the order.</span>
            </label>
          )}
          {providers.length === 0 ? (
            <p className="border border-dashed border-destructive p-4 text-sm text-destructive">Online payments are not configured yet. Please contact us to complete your order.</p>
          ) : (
            <div className="space-y-2" role="radiogroup">
              {providers.map((p) => (
                <label key={p} className={cn("flex cursor-pointer items-center gap-4 border p-4 text-sm", provider === p ? "border-foreground" : "border-border")}>
                  <input type="radio" name="provider" checked={provider === p} onChange={() => setProvider(p)} className="accent-[var(--brand)]" />
                  <span className="flex-1">
                    <span className="block font-medium">{p === "RAZORPAY" ? "Card, UPI, net banking & wallets" : "Credit / debit card"}</span>
                    <span className="text-xs text-muted-foreground">{p === "RAZORPAY" ? "Secure payment by Razorpay — international cards accepted" : "Secure payment by Stripe"}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
          <div className="mt-4 flex flex-col gap-1.5">
            <label htmlFor="note" className="text-xs text-muted-foreground">Order note (optional)</label>
            <textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={3} className="border border-input bg-card p-3 text-sm" />
          </div>
        </section>
      </div>

      <aside className="h-fit space-y-6 border border-border bg-card p-6 lg:sticky lg:top-28">
        <h2 className="font-display text-2xl">Your order</h2>
        <ul className="space-y-4">
          {view.lines.map((l) => (
            <li key={l.key} className="flex gap-4">
              <div className="relative h-20 w-16 shrink-0 bg-muted">
                <RugImage src={l.imageUrl} alt={l.title} fill sizes="64px" />
                <span className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-foreground text-[10px] text-background">{l.quantity}</span>
              </div>
              <div className="flex-1 text-sm">
                <p className="font-display text-base leading-tight">{l.title}</p>
                <p className="text-xs text-muted-foreground">{l.variantName}</p>
                {l.issue && <p className="text-xs text-destructive">{l.issue}</p>}
              </div>
              <p className="text-sm">{l.totalText}</p>
            </li>
          ))}
        </ul>
        <CouponForm view={view} />
        <div className={cn(recalc && "opacity-60")}><SummaryRows view={view} /></div>
        <div className="space-y-3 border-t border-border pt-4 text-xs leading-5">
          <p className="text-muted-foreground"><strong className="text-foreground">Duties &amp; taxes:</strong> {dutiesText}</p>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={acceptDuties} onChange={(e) => setAcceptDuties(e.target.checked)} className="mt-0.5 size-4 accent-[var(--brand)]" />
            <span>I understand the duties &amp; taxes policy and agree to the <Link href="/terms" className="underline">terms</Link> and <Link href="/returns" className="underline">returns policy</Link>.</span>
          </label>
          {errors.acceptDuties && <p className="text-destructive">{errors.acceptDuties}</p>}
        </div>
        {view.issues.length > 0 && <ul className="space-y-1 text-sm text-destructive" role="alert">{view.issues.map((i) => <li key={i}>{i}</li>)}</ul>}
        <Button type="submit" disabled={pending || recalc || blocked || !providers.length || !acceptDuties} className="h-12 w-full rounded-none text-xs tracking-[0.2em] uppercase">
          {pending ? <Loader2 className="animate-spin" /> : <><Lock className="size-3.5" /> Pay {view.total}</>}
        </Button>
        <p className="text-center text-xs text-muted-foreground">Payments are processed securely by our payment partner. We never see or store your card details.</p>
      </aside>
    </form>
  );
}
