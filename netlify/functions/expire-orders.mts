/**
 * Netlify Scheduled Function: every 15 minutes, cancels unpaid checkouts whose
 * stock reservation has expired, by calling the protected cron route.
 * Netlify sets URL to the site's main address; CRON_SECRET must be set in the site's environment variables.
 */
export default async function expireOrders() {
  const base = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.error("[expire-orders] URL or CRON_SECRET is not set");
    return new Response("not configured", { status: 500 });
  }
  const res = await fetch(`${base}/api/cron/expire-orders`, { headers: { authorization: `Bearer ${secret}` } });
  console.log("[expire-orders]", res.status, await res.text());
  return new Response("ok");
}

export const config = { schedule: "*/15 * * * *" };
