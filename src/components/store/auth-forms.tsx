"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/store/checkout-form";

function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/account";
}

function GoogleButton({ next }: { next: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      className="h-12 w-full rounded-none"
      onClick={() => authClient.signIn.social({ provider: "google", callbackURL: `/api/cart/merge?next=${encodeURIComponent(next)}` })}
    >
      Continue with Google
    </Button>
  );
}

export function LoginForm({ google }: { google: boolean }) {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const { error } = await authClient.signIn.email({ email, password });
          if (error) {
            if (error.status === 403) setError("Please verify your email first — we've sent you a new verification link.");
            else if (error.status === 429) setError("Too many attempts. Please wait a minute and try again.");
            else setError("Incorrect email or password, or this account has been disabled.");
            return;
          }
          router.push(`/api/cart/merge?next=${encodeURIComponent(next)}`);
          router.refresh();
        });
      }}
    >
      <Field label="Email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <div className="text-right"><Link href="/forgot-password" className="text-xs underline underline-offset-4">Forgot password?</Link></div>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <Button type="submit" disabled={pending} className="h-12 w-full rounded-none text-xs tracking-[0.2em] uppercase">{pending ? <Loader2 className="animate-spin" /> : "Sign in"}</Button>
      {google && <GoogleButton next={next} />}
      <p className="text-center text-sm text-muted-foreground">New here? <Link href={`/register?next=${encodeURIComponent(next)}`} className="text-foreground underline underline-offset-4">Create an account</Link></p>
    </form>
  );
}

export function RegisterForm({ google }: { google: boolean }) {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  if (sent)
    return (
      <div className="space-y-3 text-center">
        <p className="font-display text-2xl">Check your inbox</p>
        <p className="text-sm text-muted-foreground">We&apos;ve sent a verification link to <strong>{form.email}</strong>. Click it to activate your account.</p>
      </div>
    );
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        if (form.password.length < 8) return setError("Password must be at least 8 characters.");
        if (form.password !== form.confirm) return setError("Passwords do not match.");
        start(async () => {
          const { error } = await authClient.signUp.email({ name: form.name.trim(), email: form.email.trim(), password: form.password, callbackURL: `/api/cart/merge?next=${encodeURIComponent(next)}` });
          if (error) {
            setError(error.status === 422 || /exist/i.test(error.message ?? "") ? "An account with this email already exists. Try signing in." : error.message ?? "Could not create account.");
            return;
          }
          setSent(true);
          toast.success("Account created — please verify your email");
        });
      }}
    >
      <Field label="Full name" name="name" autoComplete="name" required value={form.name} onChange={set("name")} />
      <Field label="Email" name="email" type="email" autoComplete="email" required value={form.email} onChange={set("email")} />
      <Field label="Password (min. 8 characters)" name="password" type="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={set("password")} />
      <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" required value={form.confirm} onChange={set("confirm")} />
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <Button type="submit" disabled={pending} className="h-12 w-full rounded-none text-xs tracking-[0.2em] uppercase">{pending ? <Loader2 className="animate-spin" /> : "Create account"}</Button>
      {google && <GoogleButton next={next} />}
      <p className="text-center text-sm text-muted-foreground">Already have an account? <Link href="/login" className="text-foreground underline underline-offset-4">Sign in</Link></p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  if (sent) return <p className="text-sm">If an account exists for <strong>{email}</strong>, we&apos;ve emailed a link to reset your password.</p>;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
          setSent(true); // Same message whether or not the account exists (no user enumeration).
        });
      }}
    >
      <Field label="Email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Button type="submit" disabled={pending} className="h-12 w-full rounded-none text-xs tracking-[0.2em] uppercase">{pending ? <Loader2 className="animate-spin" /> : "Send reset link"}</Button>
    </form>
  );
}

export function ResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get("token");
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(params.get("error") ? "This reset link is invalid or has expired." : null);
  const [pending, start] = useTransition();
  if (!token) return <p className="text-sm text-destructive">This reset link is invalid or has expired. <Link href="/forgot-password" className="underline">Request a new one</Link>.</p>;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (password.length < 8) return setError("Password must be at least 8 characters.");
        if (password !== confirm) return setError("Passwords do not match.");
        start(async () => {
          const { error } = await authClient.resetPassword({ newPassword: password, token });
          if (error) return setError("This reset link is invalid or has expired.");
          toast.success("Password updated — please sign in");
          router.push("/login");
        });
      }}
    >
      <Field label="New password" name="password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <Button type="submit" disabled={pending} className="h-12 w-full rounded-none text-xs tracking-[0.2em] uppercase">{pending ? <Loader2 className="animate-spin" /> : "Update password"}</Button>
    </form>
  );
}
