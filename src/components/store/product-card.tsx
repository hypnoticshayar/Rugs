import Link from "next/link";
import { RugImage } from "@/components/store/rug-image";
import { PriceTag } from "@/components/store/price";
import { WishlistButton } from "@/components/store/wishlist-button";
import { QuickView } from "@/components/store/quick-view";
import type { CardData } from "@/lib/card-data";
import { cn } from "@/lib/utils";

export function ProductCard({ data, layout = "grid", priority = false }: { data: CardData; layout?: "grid" | "list"; priority?: boolean }) {
  const href = `/products/${data.slug}`;
  if (layout === "list") {
    return (
      <article className="group grid grid-cols-[140px_1fr] gap-5 border-b border-border pb-6 sm:grid-cols-[220px_1fr] sm:gap-8">
        <Link href={href} className="relative block aspect-[4/5] overflow-hidden bg-muted">
          <RugImage src={data.image} alt={data.alt} fill sizes="220px" className="transition-transform duration-700 group-hover:scale-[1.03]" />
          {data.badge && <Badge text={data.badge} />}
        </Link>
        <div className="flex flex-col gap-3 py-1">
          <div className="flex items-start justify-between gap-4">
            <Link href={href} className="font-display text-xl leading-tight hover:text-brand sm:text-2xl">
              {data.title}
            </Link>
            <WishlistButton productId={data.id} saved={data.saved} className="border border-border" />
          </div>
          <PriceTag price={data.priceText} compareAt={data.compareText} percent={data.percent} from={data.from} />
          {data.shortDescription && <p className="line-clamp-2 max-w-xl text-sm text-muted-foreground">{data.shortDescription}</p>}
          <p className="text-xs text-muted-foreground">
            {data.madeToOrder ? `Made to order · ships in ~${data.productionDays} days` : "Ready to ship"} · {data.variants.map((v) => v.name).join(" · ")}
          </p>
          <div className="mt-auto">
            <QuickView data={data} />
          </div>
        </div>
      </article>
    );
  }
  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-[4/5] overflow-hidden bg-muted">
        <Link href={href} aria-label={data.title} className="absolute inset-0">
          <RugImage
            src={data.image}
            alt={data.alt}
            fill
            priority={priority}
            sizes="(min-width:1280px) 22vw, (min-width:768px) 30vw, 50vw"
            className={cn("transition duration-700 group-hover:scale-[1.03]", data.hoverImage && "group-hover:opacity-0")}
          />
          {data.hoverImage && (
            <RugImage src={data.hoverImage} alt="" fill sizes="(min-width:1280px) 22vw, 50vw" className="opacity-0 transition duration-700 group-hover:opacity-100" />
          )}
        </Link>
        {data.badge && <Badge text={data.badge} />}
        <WishlistButton productId={data.id} saved={data.saved} className="absolute top-3 right-3" />
        <div className="pointer-events-none absolute inset-x-3 bottom-3 translate-y-2 opacity-0 transition duration-300 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 max-md:hidden">
          <QuickView data={data} variant="overlay" />
        </div>
      </div>
      <div className="flex flex-col gap-1.5 pt-4">
        <Link href={href} className="font-display text-lg leading-snug hover:text-brand">
          {data.title}
        </Link>
        <PriceTag price={data.priceText} compareAt={data.compareText} percent={data.percent} from={data.from} size="sm" />
        <p className="text-xs text-muted-foreground">{data.madeToOrder ? "Made to order" : "Ready to ship"}</p>
      </div>
    </article>
  );
}

function Badge({ text }: { text: string }) {
  return (
    <span
      className={cn(
        "absolute top-3 left-3 px-2.5 py-1 text-[10px] font-medium tracking-[0.15em] uppercase",
        text === "Sale" ? "bg-brand text-primary-foreground" : text === "Sold out" ? "bg-foreground/80 text-background" : "bg-background/90 text-foreground",
      )}
    >
      {text}
    </span>
  );
}
