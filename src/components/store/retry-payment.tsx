"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { retryPayment } from "@/app/actions/checkout";
import { launchPayment } from "@/components/store/payment-launcher";

export function RetryPayment({ number, token, providers, preferred }: { number: string; token: string; providers: ("RAZORPAY" | "STRIPE")[]; preferred: string | null }) {
  const [provider, setProvider] = useState(providers.find((p) => p === preferred) ?? providers[0]);
  const [pending, start] = useTransition();
  const router = useRouter();
  if (!providers.length) return <p className="mt-8 text-sm text-destructive">Online payments are not configured. Please contact us.</p>;
  return (
    <div className="mt-10 space-y-4">
      {providers.length > 1 && (
        <div className="flex justify-center gap-2">
          {providers.map((p) => (
            <button key={p} type="button" onClick={() => setProvider(p)} className={`border px-4 py-2 text-sm ${p === provider ? "border-foreground" : "border-border"}`}>
              {p === "RAZORPAY" ? "Card / UPI (Razorpay)" : "Card (Stripe)"}
            </button>
          ))}
        </div>
      )}
      <Button
        className="h-12 w-full rounded-none text-xs tracking-[0.2em] uppercase"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await retryPayment(number, token, provider!);
            if (!res.ok) return void toast.error(res.error);
            await launchPayment(res.data!.launch, { orderNumber: number, token }, { onError: (m) => toast.error(m), onDismiss: () => router.refresh() });
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : "Pay now"}
      </Button>
    </div>
  );
}
