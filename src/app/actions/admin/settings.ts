"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { f } from "@/lib/admin-form";
import { logAdmin } from "@/lib/audit";
import { isValidCountry } from "@/lib/countries";
import { UserFacingError } from "@/lib/action";
import { guarded, parseForm } from "./_guard";

const storeSchema = z.object({
  storeName: f.str(120).pipe(z.string().min(1)),
  supportEmail: f.optStr(200).pipe(z.string().email("Enter a valid email").nullable()),
  supportPhone: f.optStr(40),
  businessAddress: f.optStr(500),
  originCountry: f.str(2).pipe(z.string().length(2)),
  lowStockDefault: f.int(0, 1000),
  pendingOrderTtlMin: f.int(15, 1440),
});

export async function saveStoreSettings(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(storeSchema, fd);
    if (!p.ok) return p.result;
    const d = { ...p.data, originCountry: p.data.originCountry.toUpperCase() };
    if (!isValidCountry(d.originCountry)) throw new UserFacingError("Unknown origin country code.");
    await db.storeSettings.update({ where: { id: "store" }, data: d });
    await logAdmin(user.id, "settings.update", "StoreSettings", "store", d);
    return { ok: true, message: "Settings saved" };
  }, { adminOnly: true });
}

const rateSchema = z.object({
  code: f.str(3).pipe(z.string().regex(/^[A-Za-z]{3}$/, "Use a 3-letter ISO currency code")),
  rate: f.str(20).pipe(z.string().regex(/^\d{1,9}(\.\d{1,8})?$/, "Enter a positive rate")),
  symbol: f.str(8).pipe(z.string().min(1)),
  enabled: f.bool(),
});

export async function saveCurrencyRate(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(rateSchema, fd);
    if (!p.ok) return p.result;
    const code = p.data.code.toUpperCase();
    if (Number(p.data.rate) <= 0) throw new UserFacingError("Rate must be greater than zero.");
    const settings = await db.storeSettings.findUniqueOrThrow({ where: { id: "store" } });
    if (code === settings.baseCurrency) throw new UserFacingError("The base currency always has a rate of 1.");
    const data = { rate: p.data.rate, symbol: p.data.symbol, enabled: p.data.enabled };
    await db.currencyRate.upsert({ where: { code }, create: { code, ...data }, update: data });
    await logAdmin(user.id, "currency.update", "CurrencyRate", code, data);
    return { ok: true, message: `${code} saved. Existing orders keep the rate they were placed at.` };
  }, { adminOnly: true });
}

/** Pulls current reference rates from open.er-api.com (free, no key) for the enabled currencies. */
export async function refreshCurrencyRates() {
  return guarded(async (user) => {
    const settings = await db.storeSettings.findUniqueOrThrow({ where: { id: "store" } });
    const res = await fetch(`https://open.er-api.com/v6/latest/${settings.baseCurrency}`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new UserFacingError(`Rate service responded with ${res.status}.`);
    const json = (await res.json()) as { result?: string; rates?: Record<string, number> };
    if (json.result !== "success" || !json.rates) throw new UserFacingError("Rate service returned an unexpected response.");
    const currencies = await db.currencyRate.findMany();
    const updated: string[] = [];
    for (const c of currencies) {
      const r = json.rates[c.code];
      if (typeof r === "number" && r > 0) {
        await db.currencyRate.update({ where: { code: c.code }, data: { rate: r.toFixed(8) } });
        updated.push(c.code);
      }
    }
    await logAdmin(user.id, "currency.refresh", "CurrencyRate", null, { updated });
    return { ok: true, message: `Updated ${updated.length} rates: ${updated.join(", ") || "none"}` };
  }, { adminOnly: true });
}

const roleSchema = z.object({ email: f.str(200).pipe(z.string().email()), role: z.enum(["CUSTOMER", "STAFF", "ADMIN"]) });

export async function setUserRole(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(roleSchema, fd);
    if (!p.ok) return p.result;
    const target = await db.user.findUnique({ where: { email: p.data.email.toLowerCase() } });
    if (!target) throw new UserFacingError("No account with that email. Ask them to register first.");
    if (target.id === user.id && p.data.role !== "ADMIN") throw new UserFacingError("You cannot remove your own admin role.");
    if (target.role === "ADMIN" && p.data.role !== "ADMIN") {
      const admins = await db.user.count({ where: { role: "ADMIN", disabled: false } });
      if (admins <= 1) throw new UserFacingError("There must be at least one administrator.");
    }
    if (p.data.role !== "CUSTOMER" && !target.emailVerified) throw new UserFacingError("Staff accounts must have a verified email address.");
    await db.$transaction([
      db.user.update({ where: { id: target.id }, data: { role: p.data.role } }),
      // Force re-authentication so the new permissions apply cleanly.
      db.session.deleteMany({ where: { userId: target.id } }),
    ]);
    await logAdmin(user.id, "staff.role", "User", target.id, { email: target.email, from: target.role, to: p.data.role });
    return { ok: true, message: `${target.email} is now ${p.data.role.toLowerCase()}` };
  }, { adminOnly: true });
}

export async function markNotificationsRead(ids?: string[]) {
  return guarded(async () => {
    await db.adminNotification.updateMany({ where: { readAt: null, ...(ids && { id: { in: ids } }) }, data: { readAt: new Date() } });
    return { ok: true, message: "Marked as read" };
  });
}
