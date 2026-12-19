import { z } from "zod";

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function zodError(err: z.ZodError): { ok: false; error: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { ok: false, error: err.issues[0]?.message ?? "Please check the form and try again.", fieldErrors };
}

/** Maps known errors to user-safe messages; logs anything unexpected. */
export function failure(err: unknown, fallback = "Something went wrong. Please try again."): { ok: false; error: string } {
  if (err instanceof Error && ["CheckoutError", "OrderError", "AuthorizationError", "UploadError", "UserFacingError"].includes(err.name)) {
    return { ok: false, error: err.message };
  }
  console.error(err);
  return { ok: false, error: fallback };
}

export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}
