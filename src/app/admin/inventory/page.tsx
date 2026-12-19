import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { adjustStock } from "@/app/actions/admin/catalog";
import { ActionForm } from "@/components/admin/action-form";
import { PageHeader, Pagination, Panel, Pill, Table, Td, hrefWith, inputCls } from "@/components/admin/ui";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Inventory" };
const PER_PAGE = 40;

export default async function InventoryPage(props: PageProps<"/admin/inventory">) {
  const sp = await props.searchParams;
  const view = ["low", "out", "history"].includes(String(sp.view)) ? String(sp.view) : "all";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const page = Math.max(1, Number(sp.page) || 1);

  let content: React.ReactNode;
  if (view === "history") {
    const [txs, total] = await Promise.all([
      db.inventoryTransaction.findMany({
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PER_PAGE,
        take: PER_PAGE,
        include: { inventory: { include: { variant: { select: { sku: true, name: true, product: { select: { id: true, title: true } } } } } } },
      }),
      db.inventoryTransaction.count(),
    ]);
    const actorIds = [...new Set(txs.map((t) => t.actorId).filter(Boolean) as string[])];
    const actors = new Map((await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
    const orderIds = [...new Set(txs.map((t) => t.orderId).filter(Boolean) as string[])];
    const orders = new Map((await db.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, number: true } })).map((o) => [o.id, o.number]));
    content = (
      <>
        <Table head={["When", "Product", "Change", "Reserved Δ", "On hand after", "Reason", "By"]}>
          {txs.map((t) => (
            <tr key={t.id}>
              <Td className="text-xs whitespace-nowrap text-muted-foreground">{formatDateTime(t.createdAt)}</Td>
              <Td><Link href={`/admin/products/${t.inventory.variant.product.id}`} className="hover:underline">{t.inventory.variant.product.title}</Link><p className="text-xs text-muted-foreground">{t.inventory.variant.sku}</p></Td>
              <Td className={`tabular-nums ${t.change < 0 ? "text-destructive" : t.change > 0 ? "text-success" : ""}`}>{t.change > 0 ? `+${t.change}` : t.change}</Td>
              <Td className="tabular-nums">{t.reservedDelta || "—"}</Td>
              <Td className="tabular-nums">{t.quantityAfter}</Td>
              <Td className="text-xs">{t.reason.replace(/_/g, " ").toLowerCase()}{t.orderId && <> · <Link className="underline" href={`/admin/orders/${t.orderId}`}>{orders.get(t.orderId) ?? "order"}</Link></>}{t.note && <span className="block text-muted-foreground">{t.note}</span>}</Td>
              <Td className="text-xs">{t.actorId ? actors.get(t.actorId) ?? "Staff" : "System"}</Td>
            </tr>
          ))}
        </Table>
        <Pagination page={page} pageCount={Math.ceil(total / PER_PAGE)} href={(n) => hrefWith("/admin/inventory", sp, { page: n })} />
      </>
    );
  } else {
    // Low/out filters compare columns, so select matching ids with SQL first.
    let idFilter: string[] | undefined;
    if (view === "low") {
      idFilter = (await db.$queryRaw<{ id: string }[]>`SELECT id FROM "Inventory" WHERE "trackInventory" AND (quantity - reserved) > 0 AND (quantity - reserved) <= "lowStockThreshold"`).map((r) => r.id);
    } else if (view === "out") {
      idFilter = (await db.$queryRaw<{ id: string }[]>`SELECT id FROM "Inventory" WHERE "trackInventory" AND NOT "allowBackorder" AND (quantity - reserved) <= 0`).map((r) => r.id);
    }
    const where: Prisma.InventoryWhereInput = {
      variant: { product: { deletedAt: null }, ...(q && { OR: [{ sku: { contains: q, mode: "insensitive" } }, { product: { title: { contains: q, mode: "insensitive" } } }] }) },
      ...(idFilter && { id: { in: idFilter } }),
    };
    const [rows, total] = await Promise.all([
      db.inventory.findMany({
        where,
        orderBy: [{ variant: { product: { title: "asc" } } }, { variant: { sortOrder: "asc" } }],
        skip: (page - 1) * PER_PAGE,
        take: PER_PAGE,
        include: { variant: { select: { sku: true, name: true, active: true, product: { select: { id: true, title: true, availability: true } } } } },
      }),
      db.inventory.count({ where }),
    ]);
    content = (
      <>
        <Table head={["Product / variant", "Tracking", "On hand", "Reserved", "Available", "Adjust"]} empty="No inventory records match.">
          {rows.map((r) => {
            const available = r.quantity - r.reserved;
            const low = r.trackInventory && available > 0 && available <= r.lowStockThreshold;
            const out = r.trackInventory && !r.allowBackorder && available <= 0;
            return (
              <tr key={r.id}>
                <Td>
                  <Link href={`/admin/products/${r.variant.product.id}`} className="font-medium hover:underline">{r.variant.product.title}</Link>
                  <p className="text-xs text-muted-foreground">{r.variant.name} · {r.variant.sku}{!r.variant.active && " · inactive"}</p>
                </Td>
                <Td className="text-xs">{r.trackInventory ? (r.allowBackorder ? "Tracked · backorders allowed" : "Tracked") : "Not tracked"}{r.variant.product.availability === "MADE_TO_ORDER" && <span className="block text-muted-foreground">Made to order</span>}</Td>
                <Td className="tabular-nums">{r.quantity}</Td>
                <Td className="tabular-nums">{r.reserved}</Td>
                <Td>{out ? <Pill tone="bad">Out · {available}</Pill> : low ? <Pill tone="warn">Low · {available}</Pill> : <span className="tabular-nums">{available}</span>}</Td>
                <Td>
                  <ActionForm action={adjustStock} submitLabel="Set" submitVariant="outline" className="flex items-end gap-2 space-y-0 [&>div]:contents">
                    <input type="hidden" name="inventoryId" value={r.id} />
                    <input name="quantity" type="number" min={0} defaultValue={r.quantity} aria-label="On hand quantity" className={`${inputCls} w-20`} />
                    <input name="lowStockThreshold" type="number" min={0} defaultValue={r.lowStockThreshold} aria-label="Low stock threshold" title="Low-stock threshold" className={`${inputCls} w-16`} />
                    <input name="note" placeholder="Note" aria-label="Note" className={`${inputCls} w-28`} />
                  </ActionForm>
                </Td>
              </tr>
            );
          })}
        </Table>
        <Pagination page={page} pageCount={Math.ceil(total / PER_PAGE)} href={(n) => hrefWith("/admin/inventory", sp, { page: n })} />
      </>
    );
  }

  return (
    <div>
      <PageHeader title="Inventory" description="Available = on hand − reserved by unpaid checkouts. Stock is deducted when payment is confirmed." actions={<a href="/api/admin/export?type=inventory" className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted">Export CSV</a>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {[["all", "All"], ["low", "Low stock"], ["out", "Out of stock"], ["history", "History"]].map(([k, l]) => (
          <Link key={k} href={hrefWith("/admin/inventory", {}, { view: k === "all" ? null : k })} className={`rounded-md px-3 py-1.5 text-sm ${view === k ? "bg-foreground text-background" : "hover:bg-muted"}`}>{l}</Link>
        ))}
        {view !== "history" && (
          <form method="get" className="ml-auto flex gap-2">
            {view !== "all" && <input type="hidden" name="view" value={view} />}
            <input name="q" defaultValue={q} placeholder="Search SKU or product" aria-label="Search inventory" className={`${inputCls} w-56`} />
          </form>
        )}
      </div>
      {view === "all" && <Panel className="mb-4"><p className="text-xs text-muted-foreground">Tip: “Set” records the change in inventory history with your name. Reserved units are released automatically when a checkout expires.</p></Panel>}
      {content}
    </div>
  );
}
