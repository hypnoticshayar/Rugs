import { describe, expect, it } from "vitest";
import { addBusinessDays, estimateDelivery, findZone, quoteMethod, quoteShipping, rateForGroup, type MethodInput, type ZoneInput } from "@/lib/shipping";

const method = (m: Partial<MethodInput> = {}): MethodInput => ({
  id: "m1", name: "Express", carrier: "DHL", description: null, minTransitDays: 3, maxTransitDays: 6, freeShippingThreshold: null, active: true, sortOrder: 0,
  rates: [{ profileId: null, rateType: "FLAT", baseRate: 4000, perKgRate: 0, perItemRate: 1000, maxWeightKg: null }],
  ...m,
});
const zone = (z: Partial<ZoneInput>): ZoneInput => ({ id: "z", name: "Z", countries: [], taxRate: 0, taxInclusive: false, taxLabel: null, dutiesPolicy: "BUYER_PAYS", dutiesNote: null, active: true, sortOrder: 0, methods: [method()], ...z });

describe("shipping", () => {
  it("prefers a specific country zone over the rest-of-world zone", () => {
    const zones = [zone({ id: "row", countries: ["*"], sortOrder: 0 }), zone({ id: "us", countries: ["US"], sortOrder: 5 })];
    expect(findZone(zones, "us")?.id).toBe("us");
    expect(findZone(zones, "FR")?.id).toBe("row");
    expect(findZone([zone({ id: "off", countries: ["US"], active: false })], "US")).toBeNull();
  });

  it("calculates flat and weight-based rates", () => {
    expect(rateForGroup({ profileId: null, rateType: "FLAT", baseRate: 4000, perKgRate: 0, perItemRate: 1000, maxWeightKg: null }, 3, 10)).toBe(6000);
    expect(rateForGroup({ profileId: null, rateType: "WEIGHT_BASED", baseRate: 2000, perKgRate: 500, perItemRate: 0, maxWeightKg: null }, 1, 4.2)).toBe(4500);
    expect(rateForGroup({ profileId: null, rateType: "FLAT", baseRate: 1, perKgRate: 0, perItemRate: 0, maxWeightKg: 20 }, 1, 25)).toBeNull();
  });

  it("uses per-profile rates and falls back to the default rate", () => {
    const m = method({ rates: [
      { profileId: null, rateType: "FLAT", baseRate: 4000, perKgRate: 0, perItemRate: 0, maxWeightKg: null },
      { profileId: "oversized", rateType: "FLAT", baseRate: 9000, perKgRate: 0, perItemRate: 0, maxWeightKg: null },
    ] });
    const opt = quoteMethod(m, [{ profileId: "oversized", quantity: 1, weightKg: 12 }, { profileId: null, quantity: 1, weightKg: 3 }], 50000);
    expect(opt?.cost).toBe(13000);
  });

  it("applies free shipping thresholds and sorts options by cost", () => {
    const z = zone({ methods: [method({ id: "exp", rates: [{ profileId: null, rateType: "FLAT", baseRate: 9000, perKgRate: 0, perItemRate: 0, maxWeightKg: null }] }), method({ id: "std", freeShippingThreshold: 30000 })] });
    const opts = quoteShipping(z, [{ profileId: null, quantity: 1, weightKg: 5 }], 35000);
    expect(opts[0]).toMatchObject({ methodId: "std", cost: 0, isFree: true });
    expect(opts[1].methodId).toBe("exp");
    expect(quoteShipping(null, [{ profileId: null, quantity: 1, weightKg: 1 }], 1)).toEqual([]);
  });

  it("estimates delivery in business days (production + transit)", () => {
    const friday = new Date("2026-06-12T10:00:00Z");
    expect(addBusinessDays(friday, 1).getUTCDay()).toBe(1);
    const e = estimateDelivery(10, 3, 6, friday);
    expect(e.min < e.max).toBe(true);
  });
});
