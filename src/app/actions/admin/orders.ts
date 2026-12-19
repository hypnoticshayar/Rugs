"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { f } from "@/lib/admin-form";
import { logAdmin } from "@/lib/audit";
import { CARRIERS, trackingUrlFor } from "@/lib/constants";
import { MANUAL_STATUSES } from "@/lib/order-status";
import { refundOrder, updateOrderStatus, upsertShipment } from "@/lib/orders";
import { guarded, idSchema, parseForm } from "./_guard";

const statusSchema = z.object({
  orderId: idSchema,
  status: z.enum(MANUAL_STATUSES as [string, ...string[]]),
  note: f.optStr(1000),
  customerVisible: f.bool(),
  notifyCustomer: f.bool(),
  restock: f.bool(),
});

export async function changeOrderStatus(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(statusSchema, fd);
    if (!p.ok) return p.result;
    const d = p.data;
    await updateOrderStatus({
      orderId: d.orderId,
      status: d.status as (typeof MANUAL_STATUSES)[number],
      note: d.note,
      customerVisible: d.customerVisible,
      notifyCustomer: d.notifyCustomer,
      restockOnCancel: d.restock,
      actorId: user.id,
    });
    return { ok: true, message: "Order status updated" };
  });
}

const noteSchema = z.object({ orderId: idSchema, body: f.str(2000).pipe(z.string().min(1, "Write a note")), customerVisible: f.bool() });

export async function addOrderNote(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(noteSchema, fd);
    if (!p.ok) return p.result;
    await db.orderNote.create({ data: { orderId: p.data.orderId, body: p.data.body, customerVisible: p.data.customerVisible, authorId: user.id } });
    await logAdmin(user.id, "order.note", "Order", p.data.orderId);
    return { ok: true, message: "Note added" };
  });
}

const shipmentSchema = z.object({
  orderId: idSchema,
  shipmentId: f.optStr(64),
  carrier: z.enum(CARRIERS),
  carrierOther: f.optStr(80),
  trackingNumber: f.optStr(120),
  trackingUrl: f.optStr(500).pipe(z.string().url("Enter a valid tracking URL").nullable()),
  estimatedDelivery: f.optDate(),
  markShipped: f.bool(),
  notifyCustomer: f.bool(),
});

export async function saveShipment(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(shipmentSchema, fd);
    if (!p.ok) return p.result;
    const d = p.data;
    const carrier = d.carrier === "Other" ? d.carrierOther ?? "Other" : d.carrier;
    await upsertShipment({
      orderId: d.orderId,
      shipmentId: d.shipmentId,
      carrier,
      trackingNumber: d.trackingNumber,
      trackingUrl: d.trackingUrl ?? (d.trackingNumber ? trackingUrlFor(carrier, d.trackingNumber) : null),
      estimatedDelivery: d.estimatedDelivery,
      markShipped: d.markShipped,
      notifyCustomer: d.notifyCustomer,
      actorId: user.id,
    });
    return { ok: true, message: "Shipment saved" };
  });
}

const refundSchema = z.object({ orderId: idSchema, amount: f.money(), reason: f.optStr(500), restock: f.bool(), confirm: z.literal("REFUND", { error: "Type REFUND to confirm" }) });

export async function issueRefund(fd: FormData) {
  // Refunds move money — restricted to administrators.
  return guarded(async (user) => {
    const p = parseForm(refundSchema, fd);
    if (!p.ok) return p.result;
    const r = await refundOrder({ orderId: p.data.orderId, amount: p.data.amount, reason: p.data.reason, restockItems: p.data.restock, actorId: user.id });
    return { ok: true, message: r.full ? "Full refund issued" : "Partial refund issued" };
  }, { adminOnly: true });
}
