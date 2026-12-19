"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3, Boxes, ClipboardList, FileText, Gauge, Layers, Megaphone, MessageSquareQuote, Package, Palette, Percent, Settings, ShieldCheck, Ticket, Truck, Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const ADMIN_NAV = [
  { group: "Overview", items: [["/admin", "Dashboard", Gauge], ["/admin/reports", "Analytics & reports", BarChart3]] },
  { group: "Sales", items: [["/admin/orders", "Orders", ClipboardList], ["/admin/customers", "Customers", Users], ["/admin/custom-requests", "Custom requests", Palette]] },
  { group: "Catalogue", items: [["/admin/products", "Products", Package], ["/admin/categories", "Categories", Layers], ["/admin/inventory", "Inventory", Boxes], ["/admin/reviews", "Reviews", MessageSquareQuote]] },
  { group: "Marketing", items: [["/admin/campaigns", "Sale campaigns", Megaphone], ["/admin/discounts", "Discounts", Percent], ["/admin/coupons", "Coupons", Ticket]] },
  { group: "Store", items: [["/admin/shipping", "Shipping", Truck], ["/admin/content", "Content", FileText], ["/admin/settings", "Settings", Settings], ["/admin/activity", "Activity log", ShieldCheck]] },
] as const;

export function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="space-y-6 text-sm" aria-label="Admin">
      {ADMIN_NAV.map((g) => (
        <div key={g.group}>
          <p className="mb-2 px-3 text-[10px] font-medium tracking-[0.2em] text-muted-foreground uppercase">{g.group}</p>
          <ul className="space-y-0.5">
            {g.items.map(([href, label, Icon]) => {
              const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
              return (
                <li key={href}>
                  <Link href={href} onClick={onNavigate} aria-current={active ? "page" : undefined} className={cn("flex items-center gap-3 rounded-md px-3 py-2 transition-colors", active ? "bg-sidebar-accent font-medium" : "text-foreground/75 hover:bg-sidebar-accent/60")}>
                    <Icon className="size-4" strokeWidth={1.6} />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
