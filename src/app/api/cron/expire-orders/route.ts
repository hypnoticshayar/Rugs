import { NextResponse } from "next/server";
import { expirePendingOrders } from "@/lib/orders";

export const runtime = "nodejs";

/** Scheduled by vercel.json. Protected with CRON_SECRET (Vercel sends it as a Bearer token). */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const expired = await expirePendingOrders();
  return NextResponse.json({ ok: true, expired });
}
