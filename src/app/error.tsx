"use client";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <h1 className="text-4xl">Something went wrong</h1>
      <p className="mt-3 text-sm text-muted-foreground">Please try again. If the problem continues, contact us.</p>
      <button type="button" onClick={reset} className="mt-8 bg-foreground px-8 py-3 text-xs tracking-[0.2em] text-background uppercase">Try again</button>
    </main>
  );
}
