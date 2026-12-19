import Link from "next/link";
import { cn } from "@/lib/utils";

export function SectionHeading({ eyebrow, title, href, linkLabel = "View all", className, align = "left" }: { eyebrow?: string; title: string; href?: string; linkLabel?: string; className?: string; align?: "left" | "center" }) {
  return (
    <div className={cn("mb-10 flex items-end justify-between gap-6", align === "center" && "flex-col items-center text-center", className)}>
      <div>
        {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
        <h2 className="text-3xl leading-tight sm:text-4xl">{title}</h2>
      </div>
      {href && (
        <Link href={href} className="shrink-0 border-b border-foreground pb-0.5 text-xs tracking-[0.18em] uppercase hover:text-brand hover:border-brand">
          {linkLabel}
        </Link>
      )}
    </div>
  );
}
