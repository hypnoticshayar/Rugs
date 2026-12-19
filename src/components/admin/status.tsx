import { Pill } from "@/components/admin/ui";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/constants";

const ORDER_TONES: Record<string, "neutral" | "good" | "warn" | "bad" | "info"> = {
  PENDING_PAYMENT: "warn", ORDER_PLACED: "info", PAYMENT_CONFIRMED: "info", PROCESSING: "info", IN_PRODUCTION: "info", QUALITY_INSPECTION: "info",
  READY_FOR_DISPATCH: "info", SHIPPED: "good", IN_TRANSIT: "good", OUT_FOR_DELIVERY: "good", DELIVERED: "good", ON_HOLD: "warn",
  CANCELLED: "bad", RETURN_REQUESTED: "warn", RETURNED: "neutral", REFUNDED: "neutral",
};
const PAY_TONES: Record<string, "neutral" | "good" | "warn" | "bad"> = { PENDING: "warn", PAID: "good", FAILED: "bad", CANCELLED: "neutral", PARTIALLY_REFUNDED: "warn", REFUNDED: "neutral" };

export function OrderStatusPill({ status }: { status: string }) {
  return <Pill tone={ORDER_TONES[status] ?? "neutral"}>{ORDER_STATUS_LABELS[status] ?? status}</Pill>;
}
export function PaymentStatusPill({ status }: { status: string }) {
  return <Pill tone={PAY_TONES[status] ?? "neutral"}>{PAYMENT_STATUS_LABELS[status] ?? status}</Pill>;
}
