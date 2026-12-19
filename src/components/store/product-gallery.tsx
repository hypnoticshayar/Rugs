"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { RugImage } from "@/components/store/rug-image";
import { cn } from "@/lib/utils";

export function ProductGallery({ images, title }: { images: { url: string; alt: string | null }[]; title: string }) {
  const list = images.length ? images : [{ url: "/placeholders/solid-sand.svg", alt: title }];
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [open, setOpen] = useState(false);
  const current = list[index];
  const go = (d: number) => setIndex((i) => (i + d + list.length) % list.length);

  return (
    <div className="flex flex-col-reverse gap-4 lg:flex-row">
      {list.length > 1 && (
        <div className="flex gap-3 overflow-x-auto lg:w-20 lg:flex-col" role="tablist" aria-label="Product images">
          {list.map((img, i) => (
            <button
              key={img.url + i}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Show image ${i + 1}`}
              onClick={() => setIndex(i)}
              className={cn("relative aspect-[4/5] w-16 shrink-0 overflow-hidden bg-muted lg:w-full", i === index ? "ring-1 ring-foreground" : "opacity-70 hover:opacity-100")}
            >
              <RugImage src={img.url} alt="" fill sizes="80px" />
            </button>
          ))}
        </div>
      )}
      <div className="relative flex-1">
        <div
          className="relative aspect-[4/5] cursor-zoom-in overflow-hidden bg-muted"
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
          }}
          onMouseLeave={() => setZoom(null)}
          onClick={() => setOpen(true)}
        >
          <RugImage
            src={current.url}
            alt={current.alt ?? title}
            fill
            priority
            sizes="(min-width:1024px) 55vw, 100vw"
            className="transition-transform duration-200"
            style={zoom ? { transform: "scale(1.8)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
          />
        </div>
        <button type="button" onClick={() => setOpen(true)} aria-label="Open full-screen image" className="absolute right-3 bottom-3 flex size-10 items-center justify-center bg-background/90">
          <Expand className="size-4" />
        </button>
        {list.length > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Previous image" className="absolute top-1/2 left-3 flex size-10 -translate-y-1/2 items-center justify-center bg-background/90">
              <ChevronLeft className="size-4" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Next image" className="absolute top-1/2 right-3 flex size-10 -translate-y-1/2 items-center justify-center bg-background/90">
              <ChevronRight className="size-4" />
            </button>
          </>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent showCloseButton={false} className="h-[92vh] max-w-[95vw] rounded-none border-0 bg-background p-0 sm:max-w-[95vw]" onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}>
          <DialogTitle className="sr-only">{title} — image {index + 1} of {list.length}</DialogTitle>
          <div className="relative h-full w-full">
            <RugImage src={current.url} alt={current.alt ?? title} fill sizes="95vw" className="object-contain" />
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="absolute top-4 right-4 flex size-10 items-center justify-center bg-background"><X className="size-4" /></button>
          {list.length > 1 && (
            <>
              <button type="button" onClick={() => go(-1)} aria-label="Previous image" className="absolute top-1/2 left-4 flex size-12 -translate-y-1/2 items-center justify-center bg-background"><ChevronLeft /></button>
              <button type="button" onClick={() => go(1)} aria-label="Next image" className="absolute top-1/2 right-4 flex size-12 -translate-y-1/2 items-center justify-center bg-background"><ChevronRight /></button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
