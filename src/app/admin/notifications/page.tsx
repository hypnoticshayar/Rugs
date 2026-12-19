import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/utils";
import { markNotificationsRead } from "@/app/actions/admin/settings";
import { ActionButton } from "@/components/admin/action-form";
import { PageHeader, Pill } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const items = await db.adminNotification.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  const unread = items.filter((n) => !n.readAt).length;
  return (
    <div>
      <PageHeader title="Notifications" description={`${unread} unread`} actions={unread > 0 && <ActionButton action={markNotificationsRead.bind(null, undefined)}>Mark all read</ActionButton>} />
      {items.length === 0 ? <p className="rounded-lg border border-border bg-card p-10 text-center text-sm text-muted-foreground">No notifications yet. New orders, low stock, failed payments and custom requests appear here.</p> : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {items.map((n) => (
            <li key={n.id} className={`flex gap-4 p-4 ${n.readAt ? "" : "bg-brand-soft/10"}`}>
              <div className="flex-1">
                <p className="text-sm"><Pill tone={n.type === "PAYMENT_FAILED" || n.type === "LOW_INVENTORY" ? "warn" : "info"}>{n.type.replace(/_/g, " ").toLowerCase()}</Pill> <span className="ml-1 font-medium">{n.title}</span></p>
                {n.body && <p className="mt-1 text-xs whitespace-pre-line text-muted-foreground">{n.body}</p>}
                <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
              </div>
              <div className="flex shrink-0 items-start gap-2">
                {n.link && <Link href={n.link} className="text-xs underline">Open</Link>}
                {!n.readAt && <ActionButton action={markNotificationsRead.bind(null, [n.id])} variant="ghost" size="xs">Read</ActionButton>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
