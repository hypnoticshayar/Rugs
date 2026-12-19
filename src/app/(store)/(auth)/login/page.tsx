import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/store/auth-forms";
import { getCurrentUser } from "@/lib/session";
import { isGoogleEnabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/account");
  return (
    <>
      <h1 className="mb-2 text-center text-4xl">Welcome back</h1>
      <p className="mb-10 text-center text-sm text-muted-foreground">Sign in to track orders, save rugs and check out faster.</p>
      <Suspense><LoginForm google={isGoogleEnabled} /></Suspense>
    </>
  );
}
