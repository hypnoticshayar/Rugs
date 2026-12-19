import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/session";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminTopbar } from "@/components/admin/admin-topbar";
import { BrandLogo } from "@/components/brand-logo";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdminPage();
  const unread = await db.adminNotification.count({ where: { readAt: null } });
  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 overflow-y-auto border-r border-sidebar-border bg-sidebar p-5 lg:block">
        <Link href="/admin" className="mb-8 flex items-center gap-3 px-3">
          <BrandLogo className="size-10" />
          <span>
            <span className="font-display text-xl tracking-[0.15em] uppercase">TrueTufted</span>
            <span className="block text-[10px] tracking-[0.3em] text-muted-foreground uppercase">Admin</span>
          </span>
        </Link>
        <AdminNav />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopbar user={{ name: user.name, email: user.email, role: user.role }} unread={unread} />
        <main className="flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
