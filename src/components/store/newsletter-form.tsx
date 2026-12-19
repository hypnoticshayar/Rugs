"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ArrowRight, Loader2 } from "lucide-react";
import { subscribeNewsletter } from "@/app/actions/preferences";
import { cn } from "@/lib/utils";

export function NewsletterForm({ source = "footer", tone = "light" }: { source?: string; tone?: "light" | "dark" }) {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  if (done) return <p className="text-sm">Thank you — you&apos;re on the list.</p>;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await subscribeNewsletter(email, source);
          if (res.ok) setDone(true);
          else toast.error(res.error);
        });
      }}
      className={cn("flex border-b", tone === "dark" ? "border-background/40" : "border-foreground/40")}
    >
      <label htmlFor={`nl-${source}`} className="sr-only">Email address</label>
      <input
        id={`nl-${source}`}
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Your email address"
        className={cn("h-12 flex-1 bg-transparent text-sm outline-none", tone === "dark" ? "placeholder:text-background/60" : "placeholder:text-muted-foreground")}
      />
      <button type="submit" disabled={pending} aria-label="Subscribe" className="px-2">
        {pending ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
      </button>
    </form>
  );
}
