"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Menu, Search, X } from "lucide-react";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { BrandLogo } from "@/components/brand-logo";

type NavCategory = { name: string; slug: string; children: { name: string; slug: string }[] };

export function MobileNav({ categories, signedIn }: { categories: NavCategory[]; signedIn: boolean }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <button type="button" className="-ml-2 inline-flex size-10 items-center justify-center lg:hidden" aria-label="Open menu">
          <Menu className="size-5" />
        </button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[88vw] max-w-sm overflow-y-auto bg-background p-0">
        <SheetHeader className="border-b border-border p-6">
          <SheetTitle className="flex items-center gap-3 font-display text-xl tracking-[0.18em] uppercase"><BrandLogo className="size-10" />TrueTufted</SheetTitle>
        </SheetHeader>
        <nav className="flex flex-col p-6 text-sm" aria-label="Mobile">
          {[
            ["/shop", "Shop all rugs"],
            ["/shop?sort=newest", "New arrivals"],
            ["/shop?sale=1", "Sale"],
            ["/custom-rugs", "Custom rugs"],
          ].map(([href, label]) => (
            <SheetClose asChild key={href}>
              <Link href={href} className="border-b border-border py-3.5 tracking-[0.1em] uppercase">{label}</Link>
            </SheetClose>
          ))}
          <p className="eyebrow mt-8 mb-2">Collections</p>
          {categories.map((c) => (
            <SheetClose asChild key={c.slug}>
              <Link href={`/collections/${c.slug}`} className="py-2 text-foreground/80">{c.name}</Link>
            </SheetClose>
          ))}
          <p className="eyebrow mt-8 mb-2">More</p>
          {[
            ["/craftsmanship", "Our craftsmanship"],
            ["/about", "About us"],
            ["/track-order", "Track my order"],
            ["/wishlist", "Wishlist"],
            [signedIn ? "/account" : "/login", signedIn ? "My account" : "Sign in"],
            ["/contact", "Contact"],
          ].map(([href, label]) => (
            <SheetClose asChild key={href}>
              <Link href={href} className="py-2 text-foreground/80">{label}</Link>
            </SheetClose>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}

export function SearchDialog() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" aria-label="Search" className="inline-flex size-10 items-center justify-center hover:text-brand">
          <Search className="size-[18px]" />
        </button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="top-24 max-w-2xl translate-y-0 rounded-none p-0 sm:max-w-2xl">
        <DialogTitle className="sr-only">Search rugs</DialogTitle>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setOpen(false);
            router.push(`/shop?q=${encodeURIComponent(q.trim())}`);
          }}
          className="flex items-center gap-3 px-5"
        >
          <Search className="size-5 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search rugs, colours, styles…"
            aria-label="Search"
            className="h-16 flex-1 bg-transparent font-display text-xl outline-none placeholder:text-muted-foreground"
          />
          <button type="button" onClick={() => setOpen(false)} aria-label="Close search" className="p-2">
            <X className="size-4" />
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
