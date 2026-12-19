import { ProductCard } from "@/components/store/product-card";
import type { CardData } from "@/lib/card-data";
import { cn } from "@/lib/utils";

export function ProductGrid({ items, className, columns = 4 }: { items: CardData[]; className?: string; columns?: 3 | 4 }) {
  return (
    <div className={cn("grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3", columns === 4 && "xl:grid-cols-4", className)}>
      {items.map((item, i) => (
        <ProductCard key={item.id} data={item} priority={i < 4} />
      ))}
    </div>
  );
}
