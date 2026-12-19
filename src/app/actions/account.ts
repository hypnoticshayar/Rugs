"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/session";
import { addressSchema } from "@/lib/checkout";
import { failure, zodError, type ActionResult } from "@/lib/action";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(120),
  phone: z.string().trim().max(30).regex(/^(\+?[0-9 ()-]{6,30})?$/, "Enter a valid phone number").optional(),
});

export async function updateProfile(input: z.infer<typeof profileSchema>): Promise<ActionResult> {
  try {
    const user = await assertUser();
    const parsed = profileSchema.safeParse(input);
    if (!parsed.success) return zodError(parsed.error);
    await db.user.update({ where: { id: user.id }, data: { name: parsed.data.name, phone: parsed.data.phone || null } });
    revalidatePath("/account", "layout");
    return { ok: true, message: "Profile updated" };
  } catch (err) {
    return failure(err);
  }
}

const savedAddressSchema = z.object({
  id: z.string().optional(),
  label: z.string().trim().max(40).optional(),
  address: addressSchema,
  isDefaultShipping: z.boolean(),
  isDefaultBilling: z.boolean(),
});

export async function saveAddress(input: z.infer<typeof savedAddressSchema>): Promise<ActionResult> {
  try {
    const user = await assertUser();
    const parsed = savedAddressSchema.safeParse(input);
    if (!parsed.success) return zodError(parsed.error);
    const { id, label, address: a, isDefaultShipping, isDefaultBilling } = parsed.data;
    const data = {
      label: label || null,
      fullName: a.fullName,
      company: a.company || null,
      line1: a.line1,
      line2: a.line2 || null,
      city: a.city,
      state: a.state || null,
      postalCode: a.postalCode || null,
      country: a.country.toUpperCase(),
      phone: a.phone || null,
      isDefaultShipping,
      isDefaultBilling,
    };
    await db.$transaction(async (tx) => {
      if (isDefaultShipping) await tx.address.updateMany({ where: { userId: user.id }, data: { isDefaultShipping: false } });
      if (isDefaultBilling) await tx.address.updateMany({ where: { userId: user.id }, data: { isDefaultBilling: false } });
      if (id) {
        const owned = await tx.address.findFirst({ where: { id, userId: user.id } });
        if (!owned) throw new Error("Address not found");
        await tx.address.update({ where: { id }, data });
      } else {
        if ((await tx.address.count({ where: { userId: user.id } })) >= 20) throw new Error("Address limit reached");
        await tx.address.create({ data: { ...data, userId: user.id } });
      }
    });
    revalidatePath("/account/addresses");
    return { ok: true, message: "Address saved" };
  } catch (err) {
    return failure(err);
  }
}

export async function deleteAddress(id: string): Promise<ActionResult> {
  try {
    const user = await assertUser();
    await db.address.deleteMany({ where: { id, userId: user.id } });
    revalidatePath("/account/addresses");
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}
