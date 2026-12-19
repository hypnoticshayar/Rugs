import Image, { type ImageProps } from "next/image";
import { cn } from "@/lib/utils";

/** next/image wrapper: SVG placeholders and local uploads are served unoptimised. */
export function RugImage({ src, alt, className, ...props }: Omit<ImageProps, "src"> & { src: string | null | undefined }) {
  const url = src || "/placeholders/solid-sand.svg";
  // Only hosts listed in next.config images.remotePatterns go through the optimiser.
  const optimisable = url.startsWith("https://res.cloudinary.com/") || url.startsWith("https://i.etsystatic.com/") || (url.startsWith("/") && !url.startsWith("/uploads/"));
  const unoptimized = url.endsWith(".svg") || !optimisable;
  return <Image src={url} alt={alt} unoptimized={unoptimized} className={cn("object-cover", className)} {...props} />;
}
