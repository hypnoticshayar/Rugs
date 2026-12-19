"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Eye, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RugImage } from "@/components/store/rug-image";
import { PriceTag } from "@/components/store/price";
import { addToCart } from "@/app/actions/cart";
import type { CardData } from "@/lib/card-data";
import { cn } from "@/lib/utils";

export function QuickView({ data, variant = "inline" }: { data: CardData; variant?: "overlay" | "inline" }) {
  const firstAvailable = data.variants.find((v) => v.available)?.id ?? data.variants[0]?.id;
  const router = useRouter();
  const [selected, setSelected] = useState(firstAvailable);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const current = data.variants.find((v) => v.id === selected);

  const add = () =>
    start(async () => {
      if (!selected) return;
      const res = await addToCart({ variantId: selected, quantity: 1 });
      if (res.ok) {
        toast.success(`${data.title} added to your cart`, { action: { label: "View cart", onClick: () => router.push("/cart") } });
        setOpen(false);
      } else toast.error(res.error);
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center justify-center gap-2 text-xs tracking-[0.15em] uppercase transition-colors",
            variant === "overlay" ? "h-10 w-full bg-background/95 backdrop-blur hover:bg-foreground hover:text-background" : "h-10 border border-border px-4 hover:border-foreground",
          )}
        >
          <Eye className="size-3.5" /> Quick view
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <div className="grid sm:grid-cols-2">
          <div className="relative aspect-[4/5] bg-muted">
            <RugImage src={data.image} alt={data.alt} fill sizes="400px" />
          </div>
          <div className="flex flex-col gap-4 p-6 sm:p-8">
            <DialogTitle className="font-display text-2xl font-normal">{data.title}</DialogTitle>
            <PriceTag price={current?.priceText ?? data.priceText} compareAt={data.variants.length === 1 ? data.compareText : null} />
            {data.shortDescription && <DialogDescription className="text-sm leading-6">{data.shortDescription}</DialogDescription>}
            <div>
              <p className="eyebrow mb-2">Size</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Size">
                {data.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={selected === v.id}
                    disabled={!v.available}
                    onClick={() => setSelected(v.id)}
                    className={cn(
                      "h-9 border px-3 text-sm transition-colors disabled:cursor-not-allowed disabled:text-muted-foreground disabled:line-through",
                      selected === v.id ? "border-foreground bg-foreground text-background" : "border-border hover:border-foreground",
                    )}
                  >
                    {v.name}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{data.madeToOrder ? `Made to order — production about ${data.productionDays} days before dispatch.` : "Ready to ship within 2–3 business days."}</p>
            <div className="mt-auto flex flex-col gap-2">
              <Button size="lg" className="h-12 rounded-none tracking-[0.15em] uppercase" disabled={pending || data.soldOut || !current?.available} onClick={add}>
                {pending ? <Loader2 className="animate-spin" /> : data.soldOut ? "Sold out" : "Add to cart"}
              </Button>
              <Link href={`/products/${data.slug}`} className="text-center text-sm underline underline-offset-4" onClick={() => setOpen(false)}>
                View full details
              </Link>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
