import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { mergeGuestCartInto } from "@/lib/cart";

/** After sign-in (including OAuth), merge the guest cart and continue to `next`. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = url.searchParams.get("next") ?? "/account";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/account";
  const user = await getCurrentUser();
  if (user) await mergeGuestCartInto(user.id);
  return NextResponse.redirect(new URL(safeNext, url.origin));
}
