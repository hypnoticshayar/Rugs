import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Verify email", robots: { index: false } };

export default async function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  const sp = await searchParams;
  const failed = Boolean(sp.error);
  return (
    <div className="text-center">
      <h1 className="text-4xl">{failed ? "Link expired" : "Email verified"}</h1>
      <p className="mt-4 text-sm text-muted-foreground">
        {failed ? "This verification link is invalid or has expired. Sign in to receive a new one." : "Your email address has been confirmed."}
      </p>
      <Link href={failed ? "/login" : "/account"} className="mt-8 inline-flex h-12 items-center bg-foreground px-8 text-xs tracking-[0.2em] text-background uppercase">
        {failed ? "Sign in" : "Go to my account"}
      </Link>
    </div>
  );
}
