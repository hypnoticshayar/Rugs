"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { f, splitList } from "@/lib/admin-form";
import { logAdmin } from "@/lib/audit";
import { isValidCountry } from "@/lib/countries";
import { UserFacingError } from "@/lib/action";
import { guarded, idSchema, parseForm } from "./_guard";

const zoneSchema = z.object({
  id: f.optStr(64),
  name: f.str(120).pipe(z.string().min(1, "Name is required")),
  countries: f.text(3000),
  taxRate: f.money(),
  taxInclusive: f.bool(),
  taxLabel: f.optStr(60),
  dutiesPolicy: z.enum(["BUYER_PAYS", "INCLUDED", "NOT_APPLICABLE"]),
  dutiesNote: f.optStr(500),
  active: f.bool(),
  sortOrder: f.int(0, 1000).default(0),
});

export async function saveZone(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(zoneSchema, fd);
    if (!p.ok) return p.result;
    const { id, countries: raw, ...d } = p.data;
    const countries = splitList(raw).map((c) => c.toUpperCase());
    const invalid = countries.filter((c) => c !== "*" && !isValidCountry(c));
    if (!countries.length) throw new UserFacingError("Add at least one ISO country code, or * for rest of world.");
    if (invalid.length) throw new UserFacingError(`Unknown country codes: ${invalid.join(", ")}`);
    if (Number(d.taxRate) > 100) throw new UserFacingError("Tax rate must be a percentage up to 100.");
    const data = { ...d, countries };
    const saved = id ? await db.shippingZone.update({ where: { id }, data }) : await db.shippingZone.create({ data });
    await logAdmin(user.id, id ? "shipping.zone.update" : "shipping.zone.create", "ShippingZone", saved.id, { name: d.name, countries });
    return { ok: true, message: "Zone saved" };
  });
}

export async function deleteZone(id: string) {
  return guarded(async (user) => {
    await db.shippingZone.delete({ where: { id } });
    await logAdmin(user.id, "shipping.zone.delete", "ShippingZone", id);
    return { ok: true, message: "Zone deleted" };
  });
}

const methodSchema = z.object({
  zoneId: idSchema,
  id: f.optStr(64),
  name: f.str(120).pipe(z.string().min(1, "Name is required")),
  carrier: f.optStr(80),
  description: f.optStr(300),
  minTransitDays: f.int(0, 120),
  maxTransitDays: f.int(0, 120),
  freeShippingThreshold: f.optMoney(),
  active: f.bool(),
  sortOrder: f.int(0, 1000).default(0),
});

export async function saveMethod(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(methodSchema, fd);
    if (!p.ok) return p.result;
    const { id, ...d } = p.data;
    if (d.maxTransitDays < d.minTransitDays) throw new UserFacingError("Maximum transit days must be at least the minimum.");
    const saved = id ? await db.shippingMethod.update({ where: { id, zoneId: d.zoneId }, data: d }) : await db.shippingMethod.create({ data: d });
    await logAdmin(user.id, id ? "shipping.method.update" : "shipping.method.create", "ShippingMethod", saved.id, { name: d.name });
    return { ok: true, message: "Method saved" };
  });
}

export async function deleteMethod(id: string) {
  return guarded(async (user) => {
    await db.shippingMethod.delete({ where: { id } });
    await logAdmin(user.id, "shipping.method.delete", "ShippingMethod", id);
    return { ok: true, message: "Method deleted" };
  });
}

const rateSchema = z.object({
  methodId: idSchema,
  id: f.optStr(64),
  profileId: f.optStr(64),
  rateType: z.enum(["FLAT", "WEIGHT_BASED"]),
  baseRate: f.money(),
  perKgRate: f.money(),
  perItemRate: f.money(),
  maxWeightKg: f.optMoney(),
});

export async function saveRate(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(rateSchema, fd);
    if (!p.ok) return p.result;
    const { id, ...d } = p.data;
    const saved = id ? await db.shippingRate.update({ where: { id, methodId: d.methodId }, data: d }) : await db.shippingRate.create({ data: d });
    await logAdmin(user.id, "shipping.rate.save", "ShippingRate", saved.id, { ...d });
    return { ok: true, message: "Rate saved" };
  });
}

export async function deleteRate(id: string) {
  return guarded(async (user) => {
    await db.shippingRate.delete({ where: { id } });
    await logAdmin(user.id, "shipping.rate.delete", "ShippingRate", id);
    return { ok: true, message: "Rate deleted" };
  });
}

const profileSchema = z.object({ id: f.optStr(64), name: f.str(80).pipe(z.string().min(1)), description: f.optStr(300), isDefault: f.bool() });

export async function saveProfile(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(profileSchema, fd);
    if (!p.ok) return p.result;
    const { id, ...d } = p.data;
    const saved = await db.$transaction(async (tx) => {
      if (d.isDefault) await tx.shippingProfile.updateMany({ data: { isDefault: false } });
      return id ? tx.shippingProfile.update({ where: { id }, data: d }) : tx.shippingProfile.create({ data: d });
    });
    await logAdmin(user.id, "shipping.profile.save", "ShippingProfile", saved.id, { name: d.name });
    return { ok: true, message: "Profile saved" };
  });
}
