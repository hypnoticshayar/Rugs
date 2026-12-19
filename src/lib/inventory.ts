import "server-only";
import type { Tx } from "@/lib/db";
import type { InventoryChangeReason } from "@/generated/prisma/client";

/**
 * Inventory policy
 * ────────────────
 * • Checkout creates an order in PENDING_PAYMENT and *reserves* stock
 *   (reserved += qty) with an atomic conditional UPDATE, so two customers can
 *   never both reserve the last rug.
 * • Verified payment *commits* the reservation (quantity -= qty, reserved -= qty).
 * • An unpaid order that expires or is cancelled *releases* the reservation.
 * • Cancelling/returning a paid order can *restock* (quantity += qty).
 * Variants with trackInventory = false (typical for made-to-order rugs) are skipped.
 */

export class OutOfStockError extends Error {
  constructor(public readonly sku: string, public readonly available: number) {
    super(`Insufficient stock for ${sku}`);
    this.name = "OutOfStockError";
  }
}

export interface StockLine {
  variantId: string;
  quantity: number;
  sku?: string | null;
}

async function record(
  tx: Tx,
  inventoryId: string,
  change: number,
  reservedDelta: number,
  reason: InventoryChangeReason,
  opts: { orderId?: string; actorId?: string | null; note?: string } = {},
) {
  const inv = await tx.inventory.findUniqueOrThrow({ where: { id: inventoryId }, select: { quantity: true } });
  await tx.inventoryTransaction.create({
    data: {
      inventoryId,
      change,
      reservedDelta,
      quantityAfter: inv.quantity,
      reason,
      orderId: opts.orderId,
      actorId: opts.actorId ?? null,
      note: opts.note,
    },
  });
}

function merge(lines: StockLine[]): StockLine[] {
  const map = new Map<string, StockLine>();
  for (const l of lines) {
    const e = map.get(l.variantId);
    if (e) e.quantity += l.quantity;
    else map.set(l.variantId, { ...l });
  }
  // Stable lock order prevents deadlocks between concurrent checkouts.
  return [...map.values()].sort((a, b) => a.variantId.localeCompare(b.variantId));
}

/** Atomically reserve stock for every tracked variant, or throw OutOfStockError. */
export async function reserveStock(tx: Tx, lines: StockLine[], orderId: string) {
  for (const line of merge(lines)) {
    const inv = await tx.inventory.findUnique({ where: { variantId: line.variantId } });
    if (!inv || !inv.trackInventory) continue;
    const updated = await tx.$executeRaw`
      UPDATE "Inventory" SET "reserved" = "reserved" + ${line.quantity}, "updatedAt" = NOW()
      WHERE "id" = ${inv.id} AND ("allowBackorder" = true OR "quantity" - "reserved" >= ${line.quantity})`;
    if (updated !== 1) {
      throw new OutOfStockError(line.sku ?? line.variantId, Math.max(0, inv.quantity - inv.reserved));
    }
    await record(tx, inv.id, 0, line.quantity, "ORDER_RESERVED", { orderId });
  }
}

/** Convert a reservation into a sale. */
export async function commitReservation(tx: Tx, lines: StockLine[], orderId: string) {
  for (const line of merge(lines)) {
    const inv = await tx.inventory.findUnique({ where: { variantId: line.variantId } });
    if (!inv || !inv.trackInventory) continue;
    await tx.$executeRaw`
      UPDATE "Inventory" SET "quantity" = "quantity" - ${line.quantity},
        "reserved" = GREATEST("reserved" - ${line.quantity}, 0), "updatedAt" = NOW()
      WHERE "id" = ${inv.id}`;
    await record(tx, inv.id, -line.quantity, -line.quantity, "ORDER_PAID", { orderId });
  }
}

/** Deduct stock directly (used when a payment arrives after the reservation expired). Throws if unavailable. */
export async function deductStock(tx: Tx, lines: StockLine[], orderId: string) {
  for (const line of merge(lines)) {
    const inv = await tx.inventory.findUnique({ where: { variantId: line.variantId } });
    if (!inv || !inv.trackInventory) continue;
    const updated = await tx.$executeRaw`
      UPDATE "Inventory" SET "quantity" = "quantity" - ${line.quantity}, "updatedAt" = NOW()
      WHERE "id" = ${inv.id} AND ("allowBackorder" = true OR "quantity" - "reserved" >= ${line.quantity})`;
    if (updated !== 1) throw new OutOfStockError(line.sku ?? line.variantId, Math.max(0, inv.quantity - inv.reserved));
    await record(tx, inv.id, -line.quantity, 0, "ORDER_PAID", { orderId, note: "Committed after reservation expiry" });
  }
}

export async function releaseReservation(tx: Tx, lines: StockLine[], orderId: string) {
  for (const line of merge(lines)) {
    const inv = await tx.inventory.findUnique({ where: { variantId: line.variantId } });
    if (!inv || !inv.trackInventory) continue;
    await tx.$executeRaw`
      UPDATE "Inventory" SET "reserved" = GREATEST("reserved" - ${line.quantity}, 0), "updatedAt" = NOW()
      WHERE "id" = ${inv.id}`;
    await record(tx, inv.id, 0, -line.quantity, "RESERVATION_RELEASED", { orderId });
  }
}

export async function restock(tx: Tx, lines: StockLine[], orderId: string, reason: "ORDER_CANCELLED" | "RETURNED", actorId?: string | null) {
  for (const line of merge(lines)) {
    const inv = await tx.inventory.findUnique({ where: { variantId: line.variantId } });
    if (!inv || !inv.trackInventory) continue;
    await tx.inventory.update({ where: { id: inv.id }, data: { quantity: { increment: line.quantity } } });
    await record(tx, inv.id, line.quantity, 0, reason, { orderId, actorId });
  }
}

/** Manual stock adjustment from the admin (set absolute quantity). */
export async function setStock(tx: Tx, inventoryId: string, newQuantity: number, actorId: string, note?: string) {
  const inv = await tx.inventory.findUniqueOrThrow({ where: { id: inventoryId } });
  const delta = newQuantity - inv.quantity;
  if (delta === 0) return inv;
  const updated = await tx.inventory.update({ where: { id: inventoryId }, data: { quantity: newQuantity } });
  await record(tx, inventoryId, delta, 0, delta > 0 ? "RESTOCK" : "MANUAL_ADJUSTMENT", { actorId, note });
  return updated;
}

export function availableQuantity(inv: { trackInventory: boolean; quantity: number; reserved: number; allowBackorder: boolean } | null | undefined): number {
  if (!inv || !inv.trackInventory || inv.allowBackorder) return Number.POSITIVE_INFINITY;
  return Math.max(0, inv.quantity - inv.reserved);
}
