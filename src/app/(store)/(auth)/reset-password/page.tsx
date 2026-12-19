import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/store/auth-forms";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="mb-10 text-center text-4xl">Choose a new password</h1>
      <Suspense><ResetPasswordForm /></Suspense>
    </>
  );
}
