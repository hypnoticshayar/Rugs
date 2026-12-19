"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { uploadFiles } from "@/components/admin/image-manager";
import { cn } from "@/lib/utils";

/** A text field holding an image URL, with an upload button that fills it in. */
export function ImageUrlField({ name, defaultValue, label, kind = "content", className }: { name: string; defaultValue?: string | null; label: string; kind?: "content" | "category"; className?: string }) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  return (
    <div className={cn("flex flex-col gap-1.5 text-sm", className)}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="size-9 rounded object-cover" />
        )}
        <input name={name} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Upload or paste an image URL" aria-label={label} className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm" />
        <label className="flex h-9 cursor-pointer items-center gap-1 rounded-md border border-border px-3 text-xs hover:bg-muted">
          {busy && <Loader2 className="size-3 animate-spin" />}Upload
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setBusy(true);
              try {
                const [img] = await uploadFiles([file], kind);
                setUrl(img.url);
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Upload failed");
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
      </div>
    </div>
  );
}
