import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

const SIGNATURES: { type: string; ext: string; test: (b: Uint8Array) => boolean }[] = [
  { type: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/png", ext: "png", test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  {
    type: "image/webp",
    ext: "webp",
    test: (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
  },
  { type: "image/avif", ext: "avif", test: (b) => String.fromCharCode(...b.slice(4, 12)) === "ftypavif" },
];

/** Detects the real image type from magic bytes — the client-supplied MIME type is not trusted. */
export function detectImageType(bytes: Uint8Array): { type: string; ext: string } | null {
  const sig = SIGNATURES.find((s) => s.test(bytes));
  return sig ? { type: sig.type, ext: sig.ext } : null;
}

export class UploadError extends Error {}

export interface UploadedImage {
  url: string;
  publicId: string | null;
  width: number | null;
  height: number | null;
}

export function storageConfigured(): boolean {
  return Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
}

export async function uploadImage(file: File, folder: string): Promise<UploadedImage> {
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError("Images must be 8 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectImageType(bytes);
  if (!kind) throw new UploadError("Only JPEG, PNG, WebP or AVIF images are allowed.");

  if (storageConfigured()) {
    const cloud = process.env.CLOUDINARY_CLOUD_NAME!;
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const fullFolder = `${process.env.CLOUDINARY_FOLDER ?? "truetuftedrugs"}/${folder}`;
    const toSign = `folder=${fullFolder}&timestamp=${timestamp}`;
    const signature = createHash("sha1").update(toSign + process.env.CLOUDINARY_API_SECRET).digest("hex");
    const form = new FormData();
    form.append("file", new Blob([bytes], { type: kind.type }));
    form.append("api_key", process.env.CLOUDINARY_API_KEY!);
    form.append("timestamp", timestamp);
    form.append("folder", fullFolder);
    form.append("signature", signature);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body: form });
    if (!res.ok) throw new UploadError(`Image upload failed (${res.status}).`);
    const data = (await res.json()) as { secure_url: string; public_id: string; width: number; height: number };
    return { url: data.secure_url, publicId: data.public_id, width: data.width, height: data.height };
  }

  if (process.env.NODE_ENV === "production") {
    throw new UploadError("Image storage is not configured. Set the CLOUDINARY_* environment variables.");
  }
  // Development fallback: store under /public/uploads.
  const name = `${Date.now()}-${randomBytes(6).toString("hex")}.${kind.ext}`;
  const dir = path.join(process.cwd(), "public", "uploads", folder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), bytes);
  return { url: `/uploads/${folder}/${name}`, publicId: null, width: null, height: null };
}
