import Link from "next/link";
import { Heart, ShoppingBag, User } from "lucide-react";
import { getNavCategories } from "@/lib/catalog";
import { getCartCount } from "@/lib/cart";
import { getCurrencyContext } from "@/lib/currency";
import { getCurrentUser, isStaff } from "@/lib/session";
import { CurrencySwitcher } from "@/components/store/currency-switcher";
import { MobileNav, SearchDialog } from "@/components/store/header-client";
import { BrandLogo } from "@/components/brand-logo";

export async function SiteHeader() {
  const [categories, count, ctx, user] = await Promise.all([getNavCategories(), getCartCount(), getCurrencyContext(), getCurrentUser()]);
  const nav = categories.map((c) => ({ name: c.name, slug: c.slug, children: c.children.map((ch) => ({ name: ch.name, slug: ch.slug })) }));
  return (
    <header className="theme-deep sticky top-0 z-40 border-b border-border/70 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/90">
      <div className="container-page flex h-16 items-center gap-4 lg:h-20">
        <MobileNav categories={nav} signedIn={Boolean(user)} />
        <Link href="/" className="flex items-center gap-3" aria-label="TrueTuftedRugs home">
          <BrandLogo priority className="size-11 lg:size-14" />
          <span className="hidden flex-col leading-none sm:flex">
            <span className="font-display text-xl tracking-[0.18em] uppercase lg:text-2xl">TrueTufted</span>
            <span className="text-[9px] tracking-[0.5em] text-muted-foreground uppercase">Rugs · Handmade</span>
          </span>
        </Link>

        <nav aria-label="Main" className="ml-10 hidden items-center gap-8 text-[13px] tracking-[0.12em] uppercase lg:flex">
          <Link href="/shop" className="hover:text-brand">Shop</Link>
          <div className="group relative">
            <button type="button" className="py-6 tracking-[0.12em] uppercase hover:text-brand" aria-haspopup="true">
              Collections
            </button>
            <div className="invisible absolute top-full left-1/2 w-[560px] -translate-x-1/2 border border-border bg-card p-8 opacity-0 shadow-sm transition-all group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
              <ul className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm tracking-normal normal-case">
                {nav.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/collections/${c.slug}`} className="hover:text-brand">{c.name}</Link>
                    {c.children.length > 0 && (
                      <ul className="mt-1 space-y-1 pl-3 text-muted-foreground">
                        {c.children.map((ch) => (
                          <li key={ch.slug}><Link href={`/collections/${ch.slug}`} className="hover:text-brand">{ch.name}</Link></li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <Link href="/shop?sale=1" className="hover:text-brand">Sale</Link>
          <Link href="/custom-rugs" className="hover:text-brand">Custom Rugs</Link>
          <Link href="/craftsmanship" className="hover:text-brand">Craft</Link>
        </nav>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <CurrencySwitcher current={ctx.code} options={ctx.available} className="mr-1 hidden sm:block" />
          <SearchDialog />
          <Link href={user ? (isStaff(user) ? "/account" : "/account") : "/login"} aria-label={user ? "My account" : "Sign in"} className="inline-flex size-10 items-center justify-center hover:text-brand">
            <User className="size-[18px]" />
          </Link>
          <Link href="/wishlist" aria-label="Wishlist" className="hidden size-10 items-center justify-center hover:text-brand sm:inline-flex">
            <Heart className="size-[18px]" />
          </Link>
          <Link href="/cart" aria-label={`Cart, ${count} item${count === 1 ? "" : "s"}`} className="relative inline-flex size-10 items-center justify-center hover:text-brand">
            <ShoppingBag className="size-[18px]" />
            {count > 0 && (
              <span className="absolute top-1 right-0.5 flex size-4 items-center justify-center rounded-full bg-brand text-[10px] text-primary-foreground">{count}</span>
            )}
          </Link>
        </div>
      </div>
    </header>
  );
}
