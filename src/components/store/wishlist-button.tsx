"use client";

import { Heart } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { toggleWishlist } from "@/app/actions/wishlist";
import { cn } from "@/lib/utils";

export function WishlistButton({ productId, saved, className, withLabel }: { productId: string; saved: boolean; className?: string; withLabel?: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(saved);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      aria-pressed={optimistic}
      aria-label={optimistic ? "Remove from wishlist" : "Save to wishlist"}
      disabled={pending}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        start(async () => {
          setOptimistic(!optimistic);
          const res = await toggleWishlist(productId);
          if (!res.ok) {
            if (res.error === "LOGIN_REQUIRED") {
              toast("Sign in to save rugs to your wishlist", { action: { label: "Sign in", onClick: () => router.push(`/login?next=${encodeURIComponent(location.pathname)}`) } });
            } else toast.error(res.error);
            return;
          }
          toast.success(res.message);
          router.refresh();
        });
      }}
      className={cn(
        "inline-flex items-center gap-2 transition-colors",
        withLabel ? "h-11 border border-border px-4 text-sm hover:border-foreground" : "size-9 justify-center rounded-full bg-background/90 backdrop-blur hover:bg-background",
        className,
      )}
    >
      <Heart className={cn("size-4", optimistic && "fill-brand stroke-brand")} />
      {withLabel && (optimistic ? "Saved" : "Wishlist")}
    </button>
  );
}
