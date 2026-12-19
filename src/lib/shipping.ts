/**
 * Pure shipping-rate calculation. Zones are matched by destination country; each
 * method has a default rate (profileId = null) and optional per-profile overrides
 * so oversized rugs can be charged differently. Live carrier-rate APIs (DHL, FedEx…)
 * can later replace `quoteShipping` behind the same ShippingOption interface.
 */
import { toCents } from "@/lib/money";

export type DutiesPolicyValue = "BUYER_PAYS" | "INCLUDED" | "NOT_APPLICABLE";

export interface ZoneInput {
  id: string;
  name: string;
  countries: string[];
  taxRate: number;
  taxInclusive: boolean;
  taxLabel: string | null;
  dutiesPolicy: DutiesPolicyValue;
  dutiesNote: string | null;
  active: boolean;
  sortOrder: number;
  methods: MethodInput[];
}

export interface MethodInput {
  id: string;
  name: string;
  carrier: string | null;
  description: string | null;
  minTransitDays: number;
  maxTransitDays: number;
  freeShippingThreshold: number | null; // cents
  active: boolean;
  sortOrder: number;
  rates: RateInput[];
}

export interface RateInput {
  profileId: string | null;
  rateType: "FLAT" | "WEIGHT_BASED";
  baseRate: number; // cents
  perKgRate: number; // cents
  perItemRate: number; // cents
  maxWeightKg: number | null;
}

export interface ShippingLine {
  profileId: string | null;
  quantity: number;
  weightKg: number; // per unit
}

export interface ShippingOption {
  methodId: string;
  name: string;
  carrier: string | null;
  description: string | null;
  cost: number;
  isFree: boolean;
  minTransitDays: number;
  maxTransitDays: number;
}

export function findZone<T extends Pick<ZoneInput, "countries" | "active" | "sortOrder">>(zones: T[], country: string): T | null {
  const code = country.toUpperCase();
  const active = zones.filter((z) => z.active).sort((a, b) => a.sortOrder - b.sortOrder);
  return active.find((z) => z.countries.includes(code)) ?? active.find((z) => z.countries.includes("*")) ?? null;
}

export function rateForGroup(rate: RateInput, quantity: number, totalWeightKg: number): number | null {
  if (rate.maxWeightKg != null && totalWeightKg > rate.maxWeightKg) return null;
  const extraItems = Math.max(0, quantity - 1) * rate.perItemRate;
  if (rate.rateType === "WEIGHT_BASED") {
    return rate.baseRate + Math.ceil(totalWeightKg) * rate.perKgRate + extraItems;
  }
  return rate.baseRate + extraItems;
}

export function quoteMethod(method: MethodInput, lines: ShippingLine[], merchandiseSubtotal: number): ShippingOption | null {
  if (!method.active || lines.length === 0) return null;
  const groups = new Map<string, { profileId: string | null; quantity: number; weight: number }>();
  for (const l of lines) {
    const key = l.profileId ?? "__default";
    const g = groups.get(key) ?? { profileId: l.profileId, quantity: 0, weight: 0 };
    g.quantity += l.quantity;
    g.weight += l.weightKg * l.quantity;
    groups.set(key, g);
  }
  let cost = 0;
  for (const g of groups.values()) {
    const rate =
      method.rates.find((r) => r.profileId !== null && r.profileId === g.profileId) ??
      method.rates.find((r) => r.profileId === null);
    if (!rate) return null;
    const groupCost = rateForGroup(rate, g.quantity, g.weight);
    if (groupCost === null) return null;
    cost += groupCost;
  }
  const isFree = method.freeShippingThreshold != null && merchandiseSubtotal >= method.freeShippingThreshold;
  return {
    methodId: method.id,
    name: method.name,
    carrier: method.carrier,
    description: method.description,
    cost: isFree ? 0 : cost,
    isFree,
    minTransitDays: method.minTransitDays,
    maxTransitDays: method.maxTransitDays,
  };
}

export function quoteShipping(zone: ZoneInput | null, lines: ShippingLine[], merchandiseSubtotal: number): ShippingOption[] {
  if (!zone) return [];
  return zone.methods
    .filter((m) => m.active)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((m) => quoteMethod(m, lines, merchandiseSubtotal))
    .filter((o): o is ShippingOption => o !== null)
    .sort((a, b) => a.cost - b.cost || a.minTransitDays - b.minTransitDays);
}

/** Adds business days (Mon–Fri) to a date. */
export function addBusinessDays(from: Date, days: number): Date {
  const d = new Date(from);
  let added = 0;
  while (added < days) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) added++;
  }
  return d;
}

/** Estimated delivery window = production/handling time + transit time. */
export function estimateDelivery(productionDays: number, minTransit: number, maxTransit: number, from = new Date()) {
  const handling = Math.max(1, productionDays);
  return {
    min: addBusinessDays(from, handling + minTransit),
    max: addBusinessDays(from, handling + maxTransit),
  };
}

type DecimalLike = { toString(): string } | null;

/** Map Prisma zone rows (Decimal fields) into the pure input type. */
export function toZoneInput(z: {
  id: string;
  name: string;
  countries: string[];
  taxRate: DecimalLike;
  taxInclusive: boolean;
  taxLabel: string | null;
  dutiesPolicy: DutiesPolicyValue;
  dutiesNote: string | null;
  active: boolean;
  sortOrder: number;
  methods: {
    id: string;
    name: string;
    carrier: string | null;
    description: string | null;
    minTransitDays: number;
    maxTransitDays: number;
    freeShippingThreshold: DecimalLike;
    active: boolean;
    sortOrder: number;
    rates: {
      profileId: string | null;
      rateType: "FLAT" | "WEIGHT_BASED";
      baseRate: DecimalLike;
      perKgRate: DecimalLike;
      perItemRate: DecimalLike;
      maxWeightKg: DecimalLike;
    }[];
  }[];
}): ZoneInput {
  return {
    ...z,
    taxRate: Number(z.taxRate?.toString() ?? 0),
    methods: z.methods.map((m) => ({
      ...m,
      freeShippingThreshold: m.freeShippingThreshold === null ? null : toCents(m.freeShippingThreshold),
      rates: m.rates.map((r) => ({
        profileId: r.profileId,
        rateType: r.rateType,
        baseRate: toCents(r.baseRate),
        perKgRate: toCents(r.perKgRate),
        perItemRate: toCents(r.perItemRate),
        maxWeightKg: r.maxWeightKg === null ? null : Number(r.maxWeightKg.toString()),
      })),
    })),
  };
}
