import "server-only";
import { z } from "zod";
import { assertStaff, type CurrentUser } from "@/lib/session";
import { failure, zodError, type ActionResult } from "@/lib/action";
import { formObject } from "@/lib/admin-form";

/** Wraps an admin mutation: enforces staff (or admin) role and maps errors to safe messages. */
export async function guarded<T = undefined>(
  fn: (user: CurrentUser) => Promise<ActionResult<T>>,
  opts: { adminOnly?: boolean } = {},
): Promise<ActionResult<T>> {
  try {
    const user = await assertStaff(opts);
    return await fn(user);
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && (err as { code: string }).code === "P2002") {
      return { ok: false, error: "That value is already in use (must be unique)." };
    }
    return failure(err);
  }
}

export function parseForm<S extends z.ZodType>(schema: S, fd: FormData):
  | { ok: true; data: z.infer<S> }
  | { ok: false; result: ReturnType<typeof zodError> } {
  const parsed = schema.safeParse(formObject(fd));
  if (!parsed.success) return { ok: false, result: zodError(parsed.error) };
  return { ok: true, data: parsed.data };
}

export const idSchema = z.string().min(1).max(64);
