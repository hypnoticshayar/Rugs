"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/utils";

type FormAction = (fd: FormData) => Promise<ActionResult<{ id?: string; redirect?: string } | undefined>>;

/** A form that submits to a server action, shows field errors and toasts, then refreshes or redirects. */
export function ActionForm({
  action,
  children,
  submitLabel = "Save",
  className,
  resetOnSuccess,
  redirectTo,
  successMessage,
  confirmMessage,
  footer,
  submitVariant = "default",
  id,
}: {
  id?: string;
  action: FormAction;
  children: React.ReactNode;
  submitLabel?: string;
  className?: string;
  resetOnSuccess?: boolean;
  redirectTo?: string;
  successMessage?: string;
  confirmMessage?: string;
  footer?: React.ReactNode;
  submitVariant?: "default" | "outline" | "destructive" | "secondary";
}) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});

  return (
    <form
      ref={ref}
      id={id}
      className={cn("space-y-4", className)}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirmMessage && !window.confirm(confirmMessage)) return;
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await action(fd);
          if (!res.ok) {
            setErrors(res.fieldErrors ?? {});
            toast.error(res.error);
            return;
          }
          setErrors({});
          toast.success(res.message ?? successMessage ?? "Saved");
          if (resetOnSuccess) ref.current?.reset();
          const dest = res.data?.redirect ?? redirectTo;
          if (dest) router.push(dest);
          else router.refresh();
        });
      }}
    >
      {children}
      {Object.keys(errors).length > 0 && (
        <ul className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive" role="alert">
          {Object.entries(errors).map(([k, v]) => <li key={k}><span className="font-medium">{k}</span>: {v}</li>)}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending} variant={submitVariant}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          {submitLabel}
        </Button>
        {footer}
      </div>
    </form>
  );
}

/** A single button that runs an action (optionally after confirmation). */
export function ActionButton({
  action,
  children,
  confirmMessage,
  variant = "outline",
  size = "sm",
  redirectTo,
  className,
}: {
  action: () => Promise<ActionResult<unknown>>;
  children: React.ReactNode;
  confirmMessage?: string;
  variant?: "default" | "outline" | "destructive" | "ghost" | "secondary";
  size?: "sm" | "default" | "xs";
  redirectTo?: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      disabled={pending}
      onClick={() => {
        if (confirmMessage && !window.confirm(confirmMessage)) return;
        start(async () => {
          const res = await action();
          if (!res.ok) return void toast.error(res.error);
          toast.success(res.message ?? "Done");
          const dest = (res.data as { redirect?: string } | undefined)?.redirect ?? redirectTo;
          if (dest) router.push(dest);
          else router.refresh();
        });
      }}
    >
      {pending && <Loader2 className="size-3.5 animate-spin" />}
      {children}
    </Button>
  );
}
