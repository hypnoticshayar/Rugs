"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { isValidCountry } from "@/lib/countries";
import { nextSequence } from "@/lib/orders";
import { sendEmail } from "@/lib/email/send";
import { templates } from "@/lib/email/templates";
import { notifyAdmins } from "@/lib/notify";
import { zodError, failure, type ActionResult } from "@/lib/action";

const opt = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));

const inquirySchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(120),
  email: z.email("Enter a valid email").max(200),
  phone: opt(30),
  country: z.string().refine(isValidCountry, "Select your country"),
  preferredSize: opt(100),
  preferredShape: opt(60),
  preferredMaterial: opt(60),
  colorPreferences: opt(300),
  designDescription: z.string().trim().min(10, "Tell us a little about the design").max(4000),
  budgetRange: opt(60),
  requiredBy: opt(20),
  roomType: opt(60),
  notes: opt(2000),
  referenceImages: z.array(z.string().max(500).refine((u) => u.startsWith("/uploads/inquiries/") || u.startsWith("https://res.cloudinary.com/"), "Invalid image")).max(8),
  website: z.string().max(0).optional(),
});

export async function submitInquiry(input: z.infer<typeof inquirySchema>): Promise<ActionResult<{ number: string }>> {
  const rl = await rateLimit("inquiry", 3, 3600);
  if (!rl.ok) return { ok: false, error: "You've sent several requests recently. Please try again later or email us." };
  const parsed = inquirySchema.safeParse(input);
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  try {
    const user = await getCurrentUser();
    const inquiry = await db.$transaction(async (tx) => {
      const n = await nextSequence(tx, "inquiry", 1001);
      return tx.customRugInquiry.create({
        data: {
          number: `CR-${n}`,
          userId: user?.id ?? null,
          fullName: d.fullName,
          email: d.email.toLowerCase(),
          phone: d.phone || null,
          country: d.country,
          preferredSize: d.preferredSize || null,
          preferredShape: d.preferredShape || null,
          preferredMaterial: d.preferredMaterial || null,
          colorPreferences: d.colorPreferences || null,
          designDescription: d.designDescription,
          budgetRange: d.budgetRange || null,
          requiredBy: d.requiredBy ? new Date(d.requiredBy) : null,
          roomType: d.roomType || null,
          notes: d.notes || null,
          referenceImages: d.referenceImages,
        },
      });
    });
    await sendEmail({ to: inquiry.email, ...templates.inquiryReceived(inquiry.fullName, inquiry.number) });
    await notifyAdmins("CUSTOM_REQUEST", `New custom rug request ${inquiry.number}`, [`${inquiry.fullName} <${inquiry.email}> — ${inquiry.country}`, inquiry.designDescription.slice(0, 200)], `/admin/custom-requests/${inquiry.id}`);
    return { ok: true, data: { number: inquiry.number } };
  } catch (err) {
    return failure(err);
  }
}
