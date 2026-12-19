import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  phone: string | null;
  role: "CUSTOMER" | "STAFF" | "ADMIN";
  disabled: boolean;
  image: string | null;
};

export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/** Loads the signed-in user fresh from the database (role/disabled are never trusted from the client). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await getSession();
  if (!session) return null;
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, emailVerified: true, phone: true, role: true, disabled: true, image: true },
  });
  if (!user || user.disabled) return null;
  return user;
});

export function isStaff(user: Pick<CurrentUser, "role"> | null | undefined): boolean {
  return user?.role === "ADMIN" || user?.role === "STAFF";
}

export async function requireUser(next = "/account"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** For admin pages: unauthenticated → login; authenticated non-staff → 404 (don't reveal the admin area). */
export async function requireAdminPage(opts: { adminOnly?: boolean } = {}): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (!isStaff(user)) notFound();
  if (opts.adminOnly && user.role !== "ADMIN") notFound();
  return user;
}

export class AuthorizationError extends Error {
  constructor(message = "You are not authorised to perform this action.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

/** For server actions / route handlers. Throws instead of redirecting. */
export async function assertStaff(opts: { adminOnly?: boolean } = {}): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user || !isStaff(user)) throw new AuthorizationError();
  if (opts.adminOnly && user.role !== "ADMIN") throw new AuthorizationError("Only administrators can do this.");
  return user;
}

export async function assertUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthorizationError("Please sign in to continue.");
  return user;
}
