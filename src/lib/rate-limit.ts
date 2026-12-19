import "server-only";
import { clientIp } from "@/lib/audit";

/**
 * Fixed-window rate limiter. Uses Upstash Redis (REST) when UPSTASH_REDIS_REST_URL/TOKEN
 * are configured — recommended on Vercel, where instances don't share memory — and an
 * in-memory map otherwise (fine for local development and single instances).
 */
const memory = new Map<string, { count: number; reset: number }>();

async function hitUpstash(key: string, windowSec: number): Promise<number | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  try {
    const res = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, String(windowSec), "NX"],
      ]),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result: number }[];
    return Number(data[0]?.result ?? 0);
  } catch {
    return null;
  }
}

export async function rateLimit(action: string, limit: number, windowSec: number, identifier?: string): Promise<{ ok: boolean; retryAfter: number }> {
  const id = identifier ?? (await clientIp()) ?? "anonymous";
  const key = `rl:${action}:${id}`;
  const remote = await hitUpstash(key, windowSec);
  if (remote !== null) return { ok: remote <= limit, retryAfter: windowSec };

  const now = Date.now();
  const entry = memory.get(key);
  if (!entry || entry.reset < now) {
    memory.set(key, { count: 1, reset: now + windowSec * 1000 });
    if (memory.size > 10_000) {
      for (const [k, v] of memory) if (v.reset < now) memory.delete(k);
    }
    return { ok: true, retryAfter: 0 };
  }
  entry.count += 1;
  return { ok: entry.count <= limit, retryAfter: Math.ceil((entry.reset - now) / 1000) };
}
