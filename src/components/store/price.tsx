import { cn } from "@/lib/utils";

export function PriceTag({
  price,
  compareAt,
  percent,
  from,
  className,
  size = "md",
}: {
  price: string;
  compareAt?: string | null;
  percent?: number;
  from?: boolean;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-2 gap-y-1", className)}>
      <span className={cn("text-foreground", size === "lg" ? "text-2xl" : size === "sm" ? "text-sm" : "text-[15px]", compareAt && "text-brand")}>
        {from && <span className="mr-1 text-xs text-muted-foreground">From</span>}
        {price}
      </span>
      {compareAt && (
        <span className={cn("text-muted-foreground line-through", size === "lg" ? "text-base" : "text-xs")}>
          <span className="sr-only">Original price </span>
          {compareAt}
        </span>
      )}
      {percent ? <span className="text-xs font-medium tracking-wide text-brand">−{percent}%</span> : null}
    </div>
  );
}
