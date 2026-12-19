import { describe, expect, it } from "vitest";
import { csvRecords, parseCsv } from "@/lib/csv";
import { mapEtsyRows } from "@/lib/etsy-import";

describe("CSV parsing", () => {
  it("handles quotes, escaped quotes, commas and newlines", () => {
    expect(parseCsv('a,"b,c","d ""q"" e"\r\n1,"multi\nline",3\n')).toEqual([["a", "b,c", 'd "q" e'], ["1", "multi\nline", "3"]]);
  });
});

describe("Etsy listing import", () => {
  const csv = [
    "TITLE,DESCRIPTION,PRICE,CURRENCY_CODE,QUANTITY,TAGS,MATERIALS,IMAGE1,IMAGE2,VARIATION 1 TYPE,VARIATION 1 NAME,VARIATION 1 VALUES,SKU",
    '"Moss Rug","Hand tufted",8400.00,INR,2,"rug,moss",wool,https://i.etsystatic.com/1/a.jpg,https://evil.example/x.jpg,Size,Size,"3x5,5x8",moss 1',
    ',no title,1,USD,1,,,,,,,,',
    '"Free Rug",,abc,USD,1,,,,,,,,',
  ].join("\n");
  const rows = mapEtsyRows(csvRecords(csv), "USD", { INR: 84 });

  it("maps a listing to a draft in the base currency with only Etsy CDN images", () => {
    expect(rows[0]).toMatchObject({ ok: true, draft: { title: "Moss Rug", priceBase: "100.00", quantity: 2, tags: ["rug", "moss"], material: "wool", sku: "MOSS-1", images: ["https://i.etsystatic.com/1/a.jpg"] } });
    expect(rows[0].ok && rows[0].draft.variationNote).toContain("3x5,5x8");
  });
  it("reports invalid rows with their row number", () => {
    expect(rows[1]).toEqual({ ok: false, row: 3, error: "Missing TITLE" });
    expect(rows[2]).toMatchObject({ ok: false, row: 4 });
  });
  it("refuses currencies without a configured rate", () => {
    const [r] = mapEtsyRows([{ TITLE: "X", PRICE: "10", CURRENCY_CODE: "JPY" }], "USD", {});
    expect(r.ok).toBe(false);
  });
});
