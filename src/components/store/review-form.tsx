"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { submitReview } from "@/app/actions/reviews";
import { cn } from "@/lib/utils";

export function ReviewForm({ orderItemId }: { orderItemId: string }) {
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  if (done) return <p className="text-sm">Thank you! Your review will appear once it has been approved.</p>;
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await submitReview({ orderItemId, rating, title, body });
          if (res.ok) {
            setDone(true);
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <p className="eyebrow">Write a review</p>
      <div className="flex gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)}>
            <Star className={cn("size-5 text-brand", n <= rating && "fill-current")} />
          </button>
        ))}
      </div>
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Title (optional)" aria-label="Review title" className="h-10 w-full border border-input bg-card px-3 text-sm" />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} required minLength={10} maxLength={3000} rows={4} placeholder="How does the rug look and feel in your home?" aria-label="Review" className="w-full border border-input bg-card p-3 text-sm" />
      <Button type="submit" disabled={pending} className="rounded-none">Submit review</Button>
    </form>
  );
}
