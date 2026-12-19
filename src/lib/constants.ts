// Catalogue vocabulary used by admin forms and storefront filters.
// Values are stored as plain strings so they can be extended without a migration.

export const RUG_SHAPES = ["Rectangle", "Round", "Runner", "Square", "Oval", "Irregular", "Animal Shape"] as const;

export const RUG_COLORS = [
  "Ivory",
  "Cream",
  "Beige",
  "Sand",
  "Terracotta",
  "Rust",
  "Brown",
  "Charcoal",
  "Black",
  "Grey",
  "Sage",
  "Green",
  "Blue",
  "Navy",
  "Pink",
  "Mustard",
  "Multicolor",
] as const;

export const COLOR_SWATCHES: Record<string, string> = {
  Ivory: "#f6f1e7",
  Cream: "#efe6d2",
  Beige: "#d9c7a7",
  Sand: "#c9b28c",
  Terracotta: "#b8643e",
  Rust: "#9a4a2a",
  Brown: "#6b4a33",
  Charcoal: "#3a3836",
  Black: "#1b1a19",
  Grey: "#9a9792",
  Sage: "#a3ad8f",
  Green: "#4f6b4a",
  Blue: "#5b7aa0",
  Navy: "#27364f",
  Pink: "#d8a3a0",
  Mustard: "#c89b3c",
  Multicolor: "conic-gradient(#b8643e, #c89b3c, #a3ad8f, #5b7aa0, #d8a3a0, #b8643e)",
};

export const RUG_MATERIALS = [
  "New Zealand Wool",
  "Indian Wool",
  "Wool & Viscose",
  "Wool & Bamboo Silk",
  "Wool & Cotton",
  "Acrylic",
] as const;

export const RUG_STYLES = [
  "Modern Abstract",
  "Geometric",
  "Minimalist",
  "Floral",
  "Contemporary",
  "Organic",
  "Kids",
  "Traditional",
] as const;

export const ROOMS = ["Living Room", "Bedroom", "Dining Room", "Nursery", "Hallway", "Office", "Entryway", "Kids Room"] as const;

export const STANDARD_SIZES = ["2x3 ft", "3x5 ft", "4x6 ft", "5x8 ft", "6x9 ft", "8x10 ft", "9x12 ft", "2.5x8 ft", "3 ft round", "5 ft round", "6 ft round", "8 ft round"] as const;

export const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: "Awaiting Payment",
  ORDER_PLACED: "Order Placed",
  PAYMENT_CONFIRMED: "Payment Confirmed",
  PROCESSING: "Order Processing",
  IN_PRODUCTION: "In Production",
  QUALITY_INSPECTION: "Quality Inspection",
  READY_FOR_DISPATCH: "Ready for Dispatch",
  SHIPPED: "Shipped",
  IN_TRANSIT: "In Transit",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  ON_HOLD: "On Hold",
  CANCELLED: "Cancelled",
  RETURN_REQUESTED: "Return Requested",
  RETURNED: "Returned",
  REFUNDED: "Refunded",
};

/** The happy-path progression shown on the tracking timeline. */
export const ORDER_PROGRESS = [
  "ORDER_PLACED",
  "PAYMENT_CONFIRMED",
  "PROCESSING",
  "IN_PRODUCTION",
  "QUALITY_INSPECTION",
  "READY_FOR_DISPATCH",
  "SHIPPED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  PAID: "Paid",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
  PARTIALLY_REFUNDED: "Partially Refunded",
  REFUNDED: "Refunded",
};

export const CARRIERS = ["DHL Express", "FedEx International", "UPS Worldwide", "Aramex", "India Post (EMS)", "Blue Dart", "Delhivery", "Other"] as const;

export const CARRIER_TRACKING_URLS: Record<string, string> = {
  "DHL Express": "https://www.dhl.com/global-en/home/tracking/tracking-express.html?submit=1&tracking-id={n}",
  "FedEx International": "https://www.fedex.com/fedextrack/?trknbr={n}",
  "UPS Worldwide": "https://www.ups.com/track?tracknum={n}",
  Aramex: "https://www.aramex.com/us/en/track/results?ShipmentNumber={n}",
  "India Post (EMS)": "https://www.indiapost.gov.in/",
  "Blue Dart": "https://www.bluedart.com/tracking",
  Delhivery: "https://www.delhivery.com/track/package/{n}",
};

export function trackingUrlFor(carrier: string, trackingNumber: string): string | null {
  const template = CARRIER_TRACKING_URLS[carrier];
  if (!template) return null;
  return template.replace("{n}", encodeURIComponent(trackingNumber));
}
