"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Loader2, Star, Trash2, Upload } from "lucide-react";
import { addProductImages, deleteImage, moveImage, setPrimaryImage, updateProductImage } from "@/app/actions/admin/products";
import type { ActionResult } from "@/lib/action";

type Img = { id: string; url: string; alt: string | null; isPrimary: boolean };

export type UploadedImage = { url: string; publicId: string | null; width: number | null; height: number | null };

/** Uploads stay under the hosting platform's request limit (Netlify functions accept ~6 MB). */
const MAX_SEND_BYTES = 4 * 1024 * 1024;
const MAX_EDGE_PX = 3000;

/** Large photos (e.g. straight off a phone or camera) are scaled down in the browser before upload. */
async function prepareImage(file: File): Promise<File> {
  if (file.size <= MAX_SEND_BYTES || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE_PX / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    for (const quality of [0.9, 0.82, 0.72, 0.6]) {
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
      if (blob && blob.size <= MAX_SEND_BYTES) return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    }
  } catch {
    // Fall through: the server will report the size problem.
  }
  return file;
}

/** Uploads files one at a time (each request stays small) and returns them in order. */
export async function uploadFiles(files: FileList | File[], kind: string, onProgress?: (done: number, total: number) => void) {
  const list = Array.from(files);
  const out: UploadedImage[] = [];
  for (const [i, original] of list.entries()) {
    const file = await prepareImage(original);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/upload?kind=${kind}`, { method: "POST", body: fd });
    const json = (await res.json().catch(() => ({}))) as { images?: UploadedImage[]; error?: string };
    if (!res.ok || !json.images) {
      const reason = res.status === 413 ? "file is too large" : (json.error ?? "upload failed");
      throw new Error(`${original.name}: ${reason}`);
    }
    out.push(...json.images);
    onProgress?.(i + 1, list.length);
  }
  return out;
}

export function ImageManager({ productId, images }: { productId: string; images: Img[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<ActionResult<unknown>>) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) toast.error(r.error);
      router.refresh();
    });

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    try {
      const uploaded = await uploadFiles(files, "product");
      const r = await addProductImages(productId, uploaded);
      if (!r.ok) toast.error(r.error);
      else toast.success(`${uploaded.length} image${uploaded.length === 1 ? "" : "s"} uploaded`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <div
        className="mb-4 flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files); }}
      >
        {uploading ? <Loader2 className="size-5 animate-spin" /> : <Upload className="size-5" />}
        <p>Drag real product photos here, or <button type="button" className="underline" onClick={() => input.current?.click()}>browse</button>. JPEG, PNG, WebP or AVIF up to 8 MB.</p>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      </div>
      {images.length === 0 ? (
        <p className="text-sm text-muted-foreground">No photos yet. The storefront shows a neutral placeholder until you add real photos of this rug.</p>
      ) : (
        <ul className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 ${pending ? "opacity-60" : ""}`}>
          {images.map((img, i) => (
            <li key={img.id} className="overflow-hidden rounded-lg border border-border bg-background">
              <div className="relative aspect-square bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt={img.alt ?? ""} className="size-full object-cover" />
                {img.isPrimary && <span className="absolute top-2 left-2 rounded bg-foreground px-1.5 py-0.5 text-[10px] text-background">Primary</span>}
              </div>
              <div className="space-y-2 p-2">
                <form
                  onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(() => updateProductImage(fd)); }}
                  className="flex gap-1"
                >
                  <input type="hidden" name="imageId" value={img.id} />
                  <input name="alt" defaultValue={img.alt ?? ""} placeholder="Alt text" aria-label="Alt text" className="h-7 min-w-0 flex-1 rounded border border-input px-2 text-xs" />
                  <button className="rounded border border-border px-2 text-xs">Save</button>
                </form>
                <div className="flex justify-between">
                  <div className="flex gap-1">
                    <button type="button" aria-label="Move left" disabled={i === 0} onClick={() => run(() => moveImage(productId, img.id, -1))} className="rounded p-1 hover:bg-muted disabled:opacity-30"><ArrowLeft className="size-3.5" /></button>
                    <button type="button" aria-label="Move right" disabled={i === images.length - 1} onClick={() => run(() => moveImage(productId, img.id, 1))} className="rounded p-1 hover:bg-muted disabled:opacity-30"><ArrowRight className="size-3.5" /></button>
                    {!img.isPrimary && <button type="button" aria-label="Make primary" onClick={() => run(() => setPrimaryImage(productId, img.id))} className="rounded p-1 hover:bg-muted"><Star className="size-3.5" /></button>}
                  </div>
                  <button type="button" aria-label="Delete image" onClick={() => confirm("Remove this image?") && run(() => deleteImage(productId, img.id))} className="rounded p-1 text-destructive hover:bg-destructive/10"><Trash2 className="size-3.5" /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
