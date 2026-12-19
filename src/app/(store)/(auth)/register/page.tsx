import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RegisterForm } from "@/components/store/auth-forms";
import { getCurrentUser } from "@/lib/session";
import { isGoogleEnabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/account");
  return (
    <>
      <h1 className="mb-2 text-center text-4xl">Create an account</h1>
      <p className="mb-10 text-center text-sm text-muted-foreground">Save your wishlist and follow every order from workshop to doorstep.</p>
      <Suspense><RegisterForm google={isGoogleEnabled} /></Suspense>
    </>
  );
}
