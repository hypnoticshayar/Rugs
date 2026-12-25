import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle, ArrowRight, CheckCircle2, Circle, ExternalLink, MessageSquareQuote, PackageCheck, PackageX, Palette, Plus, ShoppingBag, Tag, Truck,
  type LucideIcon,
} from "lucide-react";
import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/currency";
import { formatMoney, toCents } from "@/lib/money";
import { expirePendingOrders } from "@/lib/orders";
import { getCurrentUser } from "@/lib/session";
import { parseRange, productPerformance, salesOverTime, salesSummary, customerStats, salesWhere } from "@/lib/analytics";
import { cn, formatDateTime } from "@/lib/utils";
import { Panel, RangeTabs, Table, Td } from "@/components/admin/ui";
import { BarList, RevenueChart } from "@/components/admin/charts";
import { OrderStatusPill, PaymentStatusPill } from "@/components/admin/status";

export const metadata: Metadata = { title: "Dashboard" };

const IN_PROGRESS = ["PAYMENT_CONFIRMED", "PROCESSING", "IN_PRODUCTION", "QUALITY_INSPECTION", "READY_FOR_DISPATCH"] as const;
const env = (k: string) => Boolean(process.env[k]?.trim());

function greeting(date: Date) {
  // Store owner is in India; greet by IST.
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(date));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** A big "what to do" card: count + plain-language action, calm when there's nothing to do. */
function TodoCard({ icon: Icon, count, title, doneText, href, cta, tone = "brand" }: { icon: LucideIcon; count: number; title: string; doneText: string; href: string; cta: string; tone?: "brand" | "warn" | "danger" }) {
  const clear = count === 0;
  return (
    <Link
      href={href}
      className={cn(
        "group flex flex-col rounded-lg border p-5 transition-colors",
        clear ? "border-border bg-card hover:border-brand-soft" : tone === "danger" ? "border-destructive/40 bg-destructive/5 hover:border-destructive" : tone === "warn" ? "border-amber-500/40 bg-amber-50 hover:border-amber-500" : "border-brand/40 bg-brand/5 hover:border-brand",
      )}
    >
      <div className="flex items-start justify-between">
        <Icon className={cn("size-5", clear ? "text-muted-foreground" : tone === "danger" ? "text-destructive" : tone === "warn" ? "text-amber-600" : "text-brand")} strokeWidth={1.75} />
        {clear ? <CheckCircle2 className="size-5 text-success" /> : <span className="text-3xl leading-none font-semibold tabular-nums">{count}</span>}
      </div>
      <p className="mt-4 text-sm font-medium">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{clear ? doneText : cta}</p>
      {!clear && <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand group-hover:underline">Open <ArrowRight className="size-3" /></span>}
    </Link>
  );
}

function Stat({ label, value, help }: { label: string; value: string; help: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{help}</p>
    </div>
  );
}

export default async function AdminDashboard(props: PageProps<"/admin">) {
  const sp = await props.searchParams;
  const range = parseRange(sp, "30d");
  // Opportunistically release stale checkout reservations (the cron job does this too).
  await expirePendingOrders().catch(() => 0);

  const [settings, user] = await Promise.all([getStoreSettings(), getCurrentUser()]);
  const base = settings.baseCurrency;
  const now = new Date();
  const today = parseRange({ range: "today" }, "today", now);
  const week = parseRange({ range: "7d" }, "7d", now);
  const month = parseRange({ range: "month" }, "month", now);

  const [summary, todayS, weekS, monthS, series, top, customers, counts, recent, lowStock, outOfStock, newRequests, pendingReviews, realPhotoProducts, heroBanners, activeProducts] = await Promise.all([
    salesSummary(range),
    salesSummary(today),
    salesSummary(week),
    salesSummary(month),
    salesOverTime(range),
    productPerformance(range, 6),
    customerStats(range),
    Promise.all([
      db.order.count({ where: { status: "PENDING_PAYMENT" } }),
      db.order.count({ where: { status: { in: [...IN_PROGRESS] } } }),
      db.order.count({ where: { status: { in: ["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY"] } } }),
      db.order.count({ where: { status: "DELIVERED", deliveredAt: { gte: range.from, lt: range.to } } }),
      db.order.count({ where: { status: "CANCELLED", cancelledAt: { gte: range.from, lt: range.to } } }),
      db.order.count({ where: { ...salesWhere(range), paymentStatus: { in: ["PARTIALLY_REFUNDED", "REFUNDED"] } } }),
    ]),
    db.order.findMany({ where: { status: { not: "PENDING_PAYMENT" } }, orderBy: { createdAt: "desc" }, take: 6, select: { id: true, number: true, email: true, status: true, paymentStatus: true, total: true, currency: true, createdAt: true } }),
    db.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*)::bigint AS count FROM "Inventory" i JOIN "ProductVariant" v ON v.id = i."variantId" WHERE i."trackInventory" AND v.active AND (i.quantity - i.reserved) > 0 AND (i.quantity - i.reserved) <= i."lowStockThreshold"`,
    db.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*)::bigint AS count FROM "Inventory" i JOIN "ProductVariant" v ON v.id = i."variantId" WHERE i."trackInventory" AND NOT i."allowBackorder" AND v.active AND (i.quantity - i.reserved) <= 0`,
    db.customRugInquiry.count({ where: { status: "NEW" } }),
    db.productReview.count({ where: { status: "PENDING" } }),
    // Published products with at least one real uploaded photo (not a sample placeholder).
    db.product.count({ where: { status: "ACTIVE", deletedAt: null, images: { some: { NOT: { url: { startsWith: "/placeholders/" } } } } } }),
    db.banner.count({ where: { placement: "HERO", active: true } }),
    db.product.count({ where: { status: "ACTIVE", deletedAt: null } }),
  ]);
  const [pending, inProgress, shipped, delivered, cancelled, refunded] = counts;
  const low = Number(lowStock[0]?.count ?? 0);
  const out = Number(outOfStock[0]?.count ?? 0);
  const m = (c: number) => formatMoney(c, base);
  const firstName = user?.name && user.name !== "Store Admin" ? user.name.split(" ")[0] : null;

  // Setup checklist — each item is checked against the real configuration, not a manual tick.
  const adminEmail = user?.email ?? "";
  const setup: { done: boolean; title: string; help: string; href: string; external?: boolean }[] = [
    { done: env("CLOUDINARY_CLOUD_NAME") && env("CLOUDINARY_API_KEY") && env("CLOUDINARY_API_SECRET"), title: "Connect Cloudinary for photo uploads", help: "Add the 3 CLOUDINARY_* keys in Netlify → Environment variables, then redeploy.", href: "/admin/settings" },
    { done: env("RAZORPAY_KEY_ID") && env("RAZORPAY_KEY_SECRET") && env("RAZORPAY_WEBHOOK_SECRET"), title: "Connect Razorpay to take payments", help: "Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET in Netlify.", href: "/admin/settings" },
    { done: env("RESEND_API_KEY") && env("EMAIL_FROM"), title: "Connect Resend for order emails", help: "Add RESEND_API_KEY and EMAIL_FROM so customers get confirmations.", href: "/admin/settings" },
    { done: Boolean(settings.supportEmail), title: "Add your support email & phone", help: "Shown to customers on the contact page and in emails.", href: "/admin/settings" },
    { done: realPhotoProducts > 0, title: "Publish a rug with real photos", help: "Add a product, upload photos and set it to Active.", href: "/admin/products/new" },
    { done: heroBanners > 0, title: "Add a homepage hero photo", help: "Content → Banners → add a Hero banner with a photo of your rug.", href: "/admin/content?tab=banners" },
    { done: !/@(example\.com|truetuftedrugs\.local)$/i.test(adminEmail), title: "Use your real email for this admin account", help: "Set ADMIN_EMAIL to your own email in Netlify and redeploy.", href: "/admin/settings" },
  ];
  const setupDone = setup.filter((s) => s.done).length;

  const todos = [
    { icon: PackageCheck, count: inProgress, title: "Orders to make & ship", cta: "Paid orders waiting to be produced, packed or dispatched.", doneText: "No paid orders waiting.", href: "/admin/orders?view=open" },
    { icon: Palette, count: newRequests, title: "Custom rug requests", cta: "New enquiries waiting for your reply or quote.", doneText: "All enquiries answered.", href: "/admin/custom-requests?status=NEW" },
    { icon: MessageSquareQuote, count: pendingReviews, title: "Reviews to approve", cta: "Customer reviews waiting before they appear on the site.", doneText: "No reviews waiting.", href: "/admin/reviews?tab=PENDING" },
    { icon: AlertTriangle, count: low, title: "Sizes running low", cta: "Ready-to-ship sizes at or below their low-stock alert.", doneText: "Stock levels look fine.", href: "/admin/inventory?view=low", tone: "warn" as const },
    { icon: PackageX, count: out, title: "Sizes out of stock", cta: "Customers can't buy these until you add stock.", doneText: "Nothing out of stock.", href: "/admin/inventory?view=out", tone: "danger" as const },
  ];
  const needsAttention = todos.some((t) => t.count > 0);

  return (
    <div className="space-y-10">
      {/* Greeting + quick actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(now)}</p>
          <h1 className="mt-1 font-sans text-3xl font-semibold tracking-tight">{greeting(now)}{firstName ? `, ${firstName}` : ""}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{needsAttention ? "Here's what needs you today." : "Everything's up to date. Nice work."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/products/new" className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"><Plus className="size-4" /> Add a rug</Link>
          <Link href="/admin/orders" className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-medium hover:border-brand"><ShoppingBag className="size-4" /> Orders</Link>
          <Link href="/admin/coupons/new" className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-medium hover:border-brand"><Tag className="size-4" /> New coupon</Link>
          <a href="/" target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-medium hover:border-brand"><ExternalLink className="size-4" /> View store</a>
        </div>
      </div>

      {/* Setup checklist (hidden once everything is done) */}
      {setupDone < setup.length && (
        <Panel title={`Set up your store · ${setupDone} of ${setup.length} done`}>
          <div className="mb-5 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={setup.length} aria-valuenow={setupDone} aria-label="Setup progress">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(setupDone / setup.length) * 100}%` }} />
          </div>
          <ul className="grid gap-x-8 gap-y-4 md:grid-cols-2">
            {setup.map((s) => (
              <li key={s.title} className="flex gap-3">
                {s.done ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" /> : <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground" />}
                <div>
                  {s.done ? (
                    <p className="text-sm text-muted-foreground line-through">{s.title}</p>
                  ) : (
                    <Link href={s.href} className="text-sm font-medium hover:text-brand hover:underline">{s.title}</Link>
                  )}
                  {!s.done && <p className="mt-0.5 text-xs text-muted-foreground">{s.help}</p>}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* To-do */}
      <section>
        <h2 className="mb-4 font-sans text-base font-semibold">Needs your attention</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {todos.map((t) => <TodoCard key={t.title} {...t} />)}
        </div>
      </section>

      {/* Sales at a glance */}
      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-sans text-base font-semibold">Sales</h2>
            <p className="text-xs text-muted-foreground">Money actually received (in {base}), after refunds. Unpaid checkouts are not counted.</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Today" value={m(todayS.totalCollected - todayS.refunds)} help={`${todayS.orders} paid order${todayS.orders === 1 ? "" : "s"}`} />
          <Stat label="Last 7 days" value={m(weekS.totalCollected - weekS.refunds)} help={`${weekS.orders} paid order${weekS.orders === 1 ? "" : "s"}`} />
          <Stat label="This month" value={m(monthS.totalCollected - monthS.refunds)} help={`${monthS.orders} paid order${monthS.orders === 1 ? "" : "s"}`} />
          <Stat label="Average order" value={m(summary.aov)} help={`What a customer spends per order · ${range.label.toLowerCase()}`} />
        </div>
      </section>

      {/* Chart + breakdown */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-sans text-base font-semibold">Sales over time</h2>
          <RangeTabs base="/admin" range={range} sp={sp} />
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel className="lg:col-span-2"><RevenueChart data={series} currency={base} title={`Money received · ${range.label}`} /></Panel>
          <Panel title={`Where the money came from · ${range.label}`}>
            <dl className="space-y-2.5 text-sm">
              {(
                [
                  ["Rug sales (full price)", m(summary.gross), "Before any discounts"],
                  ["Discounts given", summary.discounts ? `−${m(summary.discounts)}` : m(0), "Sales, coupons and offers"],
                  ["Shipping paid by customers", m(summary.shipping), ""],
                  ["Tax collected", m(summary.tax), ""],
                  ["Refunded", summary.refunds ? `−${m(summary.refunds)}` : m(0), ""],
                ] as const
              ).map(([k, v, h]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{k}{h && <span className="block text-[11px] text-muted-foreground/80">{h}</span>}</dt>
                  <dd className="tabular-nums">{v}</dd>
                </div>
              ))}
              <div className="flex justify-between border-t border-border pt-2.5 font-medium"><dt>Rug sales after discounts & refunds</dt><dd className="tabular-nums">{m(summary.net)}</dd></div>
            </dl>
            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm">
              {(
                [
                  ["New customers", customers.newCustomers],
                  ["Customers who bought", customers.buyers],
                  ["Came back to buy again", customers.repeat],
                  ["Total customer accounts", customers.total],
                ] as const
              ).map(([k, v]) => (
                <div key={k}><dt className="text-[11px] text-muted-foreground">{k}</dt><dd className="text-lg font-semibold tabular-nums">{v}</dd></div>
              ))}
            </dl>
          </Panel>
        </div>
      </section>

      {/* Order journey */}
      <section>
        <h2 className="mb-1 font-sans text-base font-semibold">Order journey</h2>
        <p className="mb-4 text-xs text-muted-foreground">Click a step to see those orders.</p>
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {(
            [
              ["Waiting for payment", pending, "/admin/orders?status=PENDING_PAYMENT", "Checkout started, not paid yet"],
              ["Paid · to make & ship", inProgress, "/admin/orders?view=open", "Your to-do list"],
              ["On the way", shipped, "/admin/orders?view=shipping", "Shipped, not yet delivered"],
              ["Delivered", delivered, "/admin/orders?status=DELIVERED", range.label],
              ["Cancelled", cancelled, "/admin/orders?status=CANCELLED", range.label],
              ["Refunded", refunded, "/admin/orders?payment=REFUNDED", range.label],
            ] as const
          ).map(([label, value, href, hint]) => (
            <Link key={label} href={href} className="rounded-lg border border-border bg-card p-4 transition-colors hover:border-brand">
              <p className="text-xs font-medium">{label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Recent orders + best sellers */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2" title="Latest orders" action={<Link href="/admin/orders" className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">All orders <ArrowRight className="size-3" /></Link>}>
          <Table head={["Order", "Customer", "Progress", "Payment", "Total", "Placed"]} empty="No orders yet. When a customer pays, their order appears here.">
            {recent.map((o) => (
              <tr key={o.id} className="hover:bg-muted/40">
                <Td className="whitespace-nowrap"><Link href={`/admin/orders/${o.id}`} className="font-medium text-brand underline-offset-2 hover:underline">{o.number}</Link></Td>
                <Td className="max-w-[180px] truncate">{o.email}</Td>
                <Td><OrderStatusPill status={o.status} /></Td>
                <Td><PaymentStatusPill status={o.paymentStatus} /></Td>
                <Td className="tabular-nums">{formatMoney(toCents(o.total), o.currency)}</Td>
                <Td className="text-xs whitespace-nowrap text-muted-foreground">{formatDateTime(o.createdAt)}</Td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title={`Best-selling rugs · ${range.label}`}>
          {top.length ? (
            <BarList title="" currency={base} data={top.map((p) => ({ name: p.name, value: p.revenue / 100, extra: `${p.units} sold` }))} />
          ) : (
            <div className="py-8 text-center text-sm text-muted-foreground">
              <Truck className="mx-auto mb-2 size-6" strokeWidth={1.5} />
              No sales in this period yet.
              {activeProducts === 0 && <p className="mt-1"><Link href="/admin/products/new" className="text-brand underline">Add your first rug</Link></p>}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
