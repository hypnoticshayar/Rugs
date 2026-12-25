"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Loader2, Star, Trash2, Upload } from "lucide-react";
import { uploadFiles, type UploadedImage } from "@/components/admin/image-manager";

type Pending = UploadedImage & { alt: string };

/**
 * Photo picker for a product that doesn't exist yet. Photos upload straight away; the list
 * (order = display order, first = primary) is submitted with the form as JSON and saved
 * when the product is created.
 */
export function NewProductPhotos({ onChange }: { onChange?: (count: number) => void } = {}) {
  const input = useRef<HTMLInputElement>(null);
  const guard = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<Pending[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => onChange?.(images.length), [images.length, onChange]);

  // Block "Create product" while photos are still uploading.
  useEffect(() => {
    guard.current?.setCustomValidity(progress ? "Please wait for the photos to finish uploading." : "");
  }, [progress]);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    if (images.length + files.length > 20) {
      toast.error("A product can have up to 20 photos.");
      return;
    }
    setProgress({ done: 0, total: files.length });
    try {
      const uploaded = await uploadFiles(files, "product", (done, total) => setProgress({ done, total }));
      setImages((prev) => [...prev, ...uploaded.map((u) => ({ ...u, alt: "" }))]);
      toast.success(`${uploaded.length} photo${uploaded.length === 1 ? "" : "s"} uploaded`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }

  const move = (i: number, dir: -1 | 1) =>
    setImages((prev) => {
      const next = [...prev];
      [next[i], next[i + dir]] = [next[i + dir], next[i]];
      return next;
    });
  const makePrimary = (i: number) => setImages((prev) => [prev[i], ...prev.filter((_, j) => j !== i)]);
  const remove = (i: number) => setImages((prev) => prev.filter((_, j) => j !== i));
  const setAlt = (i: number, alt: string) => setImages((prev) => prev.map((img, j) => (j === i ? { ...img, alt } : img)));

  return (
    <div>
      <input type="hidden" name="images" value={JSON.stringify(images)} />
      <input ref={guard} aria-hidden tabIndex={-1} className="sr-only" value="" onChange={() => {}} />
      <div
        className={`mb-4 flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground transition-colors ${dragging ? "border-brand bg-brand/5" : "border-border"}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); onFiles(e.dataTransfer.files); }}
      >
        {progress ? <Loader2 className="size-6 animate-spin text-brand" /> : <Upload className="size-6 text-brand" />}
        {progress ? (
          <p>Uploading {progress.done + 1 > progress.total ? progress.total : progress.done + 1} of {progress.total}…</p>
        ) : (
          <>
            <p>
              Drag real photos of this rug here, or{" "}
              <button type="button" className="font-medium text-foreground underline underline-offset-2" onClick={() => input.current?.click()}>choose files</button>
            </p>
            <p className="text-xs">JPEG, PNG, WebP or AVIF · large photos are resized automatically · the first photo is the main one</p>
          </>
        )}
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      </div>

      {images.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((img, i) => (
            <li key={img.url} className="overflow-hidden rounded-lg border border-border bg-background">
              <div className="relative aspect-square bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt={img.alt} className="size-full object-cover" />
                {i === 0 && <span className="absolute top-2 left-2 rounded bg-foreground px-1.5 py-0.5 text-[10px] text-background">Main photo</span>}
              </div>
              <div className="space-y-2 p-2">
                <input
                  value={img.alt}
                  onChange={(e) => setAlt(i, e.target.value)}
                  maxLength={200}
                  placeholder="Alt text (optional)"
                  aria-label={`Alt text for photo ${i + 1}`}
                  className="h-7 w-full rounded border border-input px-2 text-xs"
                />
                <div className="flex justify-between">
                  <div className="flex gap-1">
                    <button type="button" aria-label="Move left" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 hover:bg-muted disabled:opacity-30"><ArrowLeft className="size-3.5" /></button>
                    <button type="button" aria-label="Move right" disabled={i === images.length - 1} onClick={() => move(i, 1)} className="rounded p-1 hover:bg-muted disabled:opacity-30"><ArrowRight className="size-3.5" /></button>
                    {i !== 0 && <button type="button" aria-label="Make main photo" title="Make main photo" onClick={() => makePrimary(i)} className="rounded p-1 hover:bg-muted"><Star className="size-3.5" /></button>}
                  </div>
                  <button type="button" aria-label="Remove photo" onClick={() => remove(i)} className="rounded p-1 text-destructive hover:bg-destructive/10"><Trash2 className="size-3.5" /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
