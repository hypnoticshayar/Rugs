"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/store/checkout-form";
import { sendContactMessage } from "@/app/actions/preferences";

export function ContactForm() {
  const [f, setF] = useState({ name: "", email: "", orderNumber: "", message: "", website: "" });
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  if (done) return <p className="font-display text-2xl">Thank you — we&apos;ll be in touch shortly.</p>;
  return (
    <form className="grid max-w-2xl gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await sendContactMessage(f); if (r.ok) setDone(true); else toast.error(r.error); }); }}>
      <Field label="Name" name="name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <Field label="Email" name="email" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      <Field label="Order number (optional)" name="orderNumber" value={f.orderNumber} onChange={(e) => setF({ ...f, orderNumber: e.target.value })} className="sm:col-span-2" />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} className="hidden" aria-hidden />
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <label htmlFor="message" className="text-xs text-muted-foreground">Message *</label>
        <textarea id="message" required rows={6} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} className="border border-input bg-card p-3 text-sm" />
      </div>
      <Button type="submit" disabled={pending} className="h-12 rounded-none text-xs tracking-[0.2em] uppercase sm:w-fit sm:px-10">Send message</Button>
    </form>
  );
}
