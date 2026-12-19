"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { CURRENCY_COOKIE } from "@/lib/currency";
import { rateLimit } from "@/lib/rate-limit";
import type { ActionResult } from "@/lib/action";
import { sendEmail, adminRecipients } from "@/lib/email/send";
import { templates } from "@/lib/email/templates";

export async function setCurrency(code: string): Promise<ActionResult> {
  const upper = code.toUpperCase().slice(0, 3);
  (await cookies()).set(CURRENCY_COOKIE, upper, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function subscribeNewsletter(email: string, source = "footer"): Promise<ActionResult> {
  const rl = await rateLimit("newsletter", 5, 600);
  if (!rl.ok) return { ok: false, error: "Too many attempts. Please try again later." };
  const parsed = z.email().max(200).safeParse(email?.trim().toLowerCase());
  if (!parsed.success) return { ok: false, error: "Please enter a valid email address." };
  await db.newsletterSubscriber.upsert({
    where: { email: parsed.data },
    update: { unsubscribedAt: null },
    create: { email: parsed.data, source: source.slice(0, 40) },
  });
  return { ok: true, message: "Thank you — you're on the list." };
}

const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(200),
  orderNumber: z.string().trim().max(40).optional(),
  message: z.string().trim().min(10, "Please write a little more").max(4000),
  website: z.string().max(0).optional(), // honeypot
});

export async function sendContactMessage(input: z.infer<typeof contactSchema>): Promise<ActionResult> {
  const rl = await rateLimit("contact", 3, 600);
  if (!rl.ok) return { ok: false, error: "Too many messages. Please try again later." };
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  const to = adminRecipients();
  if (!to.length && process.env.NODE_ENV === "production") return { ok: false, error: "Contact form is not configured. Please email us directly." };
  await sendEmail({
    to: to.length ? to : ["dev@localhost"],
    replyTo: d.email,
    ...templates.adminAlert(`Contact form: ${d.name}`, [`From: ${d.name} <${d.email}>`, d.orderNumber ? `Order: ${d.orderNumber}` : "", d.message].filter(Boolean)),
  });
  return { ok: true, message: "Thank you — we'll reply within one business day." };
}
