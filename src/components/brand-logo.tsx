import Image from "next/image";
import { cn } from "@/lib/utils";

/** The TrueTuftedRugs logo (circular badge). Size it with a `size-*` class. */
export function BrandLogo({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <Image
      src="/brand/logo-256.png"
      alt="TrueTuftedRugs logo"
      width={256}
      height={256}
      priority={priority}
      className={cn("shrink-0 rounded-full", className)}
    />
  );
}
