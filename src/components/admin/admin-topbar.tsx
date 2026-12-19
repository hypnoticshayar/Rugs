"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bell, Menu, Search } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AdminNav } from "@/components/admin/admin-nav";
import { authClient } from "@/lib/auth-client";

export function AdminTopbar({ user, unread }: { user: { name: string; email: string; role: string }; unread: number }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur lg:px-8">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <button type="button" className="lg:hidden" aria-label="Open admin menu"><Menu className="size-5" /></button>
        </SheetTrigger>
        <SheetContent side="left" className="w-72 overflow-y-auto bg-sidebar p-5">
          <SheetTitle className="mb-6 font-display text-xl">TrueTufted Admin</SheetTitle>
          <AdminNav onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <form
        role="search"
        className="flex max-w-md flex-1 items-center gap-2 rounded-md border border-border bg-card px-3"
        onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/admin/search?q=${encodeURIComponent(q.trim())}`); }}
      >
        <Search className="size-4 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search orders, products, customers…" aria-label="Admin search" className="h-9 flex-1 bg-transparent text-sm outline-none" />
      </form>
      <div className="ml-auto flex items-center gap-2">
        <Link href="/admin/notifications" className="relative flex size-9 items-center justify-center rounded-md hover:bg-muted" aria-label={`Notifications (${unread} unread)`}>
          <Bell className="size-4" />
          {unread > 0 && <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] text-primary-foreground">{unread > 99 ? "99+" : unread}</span>}
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-muted">
            <span className="flex size-8 items-center justify-center rounded-full bg-secondary font-medium">{user.name.charAt(0).toUpperCase()}</span>
            <span className="hidden sm:inline">{user.name}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal"><p className="text-sm">{user.name}</p><p className="text-xs text-muted-foreground">{user.email} · {user.role}</p></DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild><Link href="/" target="_blank">View storefront</Link></DropdownMenuItem>
            <DropdownMenuItem asChild><Link href="/account/profile">My profile</Link></DropdownMenuItem>
            <DropdownMenuItem onClick={async () => { await authClient.signOut(); router.push("/"); }}>Sign out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
