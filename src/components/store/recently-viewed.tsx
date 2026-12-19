"use client";

import { useEffect, useState } from "react";
import { getProductCards } from "@/app/actions/catalog";
import { ProductCard } from "@/components/store/product-card";
import type { CardData } from "@/lib/card-data";

const KEY = "ttr_recent";

export function RecentlyViewed({ currentId }: { currentId: string }) {
  const [items, setItems] = useState<CardData[]>([]);
  useEffect(() => {
    let ids: string[] = [];
    try {
      ids = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    } catch {}
    const next = [currentId, ...ids.filter((id) => id !== currentId)].slice(0, 9);
    localStorage.setItem(KEY, JSON.stringify(next));
    const others = next.filter((id) => id !== currentId).slice(0, 4);
    if (others.length) getProductCards(others).then(setItems).catch(() => undefined);
  }, [currentId]);
  if (!items.length) return null;
  return (
    <section className="container-page py-16">
      <h2 className="mb-8 text-3xl">Recently viewed</h2>
      <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-4">
        {items.map((d) => <ProductCard key={d.id} data={d} />)}
      </div>
    </section>
  );
}
