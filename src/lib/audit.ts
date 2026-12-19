import "server-only";
import { headers } from "next/headers";
import { db, type Tx } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export async function clientIp(): Promise<string | null> {
  try {
    const h = await headers();
    return h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null;
  } catch {
    return null;
  }
}

export async function logAdmin(
  actorId: string | null,
  action: string,
  entityType: string,
  entityId?: string | null,
  metadata?: Prisma.InputJsonValue,
  tx?: Tx,
) {
  const client = tx ?? db;
  try {
    await client.adminActivityLog.create({
      data: { actorId, action, entityType, entityId: entityId ?? null, metadata, ipAddress: tx ? null : await clientIp() },
    });
  } catch (err) {
    console.error("[audit] failed to write log", err);
  }
}
