import { NextResponse } from "next/server";
import { getCurrentUser, isStaff } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { uploadImage, UploadError } from "@/lib/upload";

export const runtime = "nodejs";

const FOLDERS = { product: "products", content: "content", inquiry: "inquiries", category: "categories" } as const;

export async function POST(request: Request) {
  const url = new URL(request.url);
  const kind = (url.searchParams.get("kind") ?? "product") as keyof typeof FOLDERS;
  if (!(kind in FOLDERS)) return NextResponse.json({ error: "Invalid upload kind" }, { status: 400 });

  // Same-origin check (CSRF defence for this cookie-authenticated endpoint).
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  if (kind === "inquiry") {
    const rl = await rateLimit("upload-inquiry", 10, 600);
    if (!rl.ok) return NextResponse.json({ error: "Too many uploads. Please try again later." }, { status: 429 });
  } else {
    const user = await getCurrentUser();
    if (!isStaff(user)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData();
  const files = form.getAll("file").filter((f): f is File => f instanceof File);
  if (!files.length) return NextResponse.json({ error: "No file provided" }, { status: 400 });
  if (files.length > 10) return NextResponse.json({ error: "Upload at most 10 images at a time" }, { status: 400 });

  try {
    const uploaded = [];
    for (const file of files) uploaded.push(await uploadImage(file, FOLDERS[kind]));
    return NextResponse.json({ images: uploaded });
  } catch (err) {
    const message = err instanceof UploadError ? err.message : "Upload failed";
    if (!(err instanceof UploadError)) console.error("[upload]", err);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
