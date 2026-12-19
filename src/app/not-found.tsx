import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <p className="eyebrow mb-4">404</p>
      <h1 className="text-5xl">This page has wandered off</h1>
      <p className="mt-4 max-w-md text-sm text-muted-foreground">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
      <div className="mt-8 flex gap-3">
        <Link href="/" className="bg-foreground px-8 py-3 text-xs tracking-[0.2em] text-background uppercase">Home</Link>
        <Link href="/shop" className="border border-foreground px-8 py-3 text-xs tracking-[0.2em] uppercase">Shop rugs</Link>
      </div>
    </main>
  );
}
