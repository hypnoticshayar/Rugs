"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AddressForm, type AddressFields } from "@/components/store/checkout-form";
import { deleteAddress, saveAddress } from "@/app/actions/account";
import type { Country } from "@/lib/countries";
import { countryName } from "@/lib/countries";

type Saved = { id: string; label: string; isDefaultShipping: boolean; isDefaultBilling: boolean; address: AddressFields };
const blank: Omit<Saved, "id"> & { id?: string } = { label: "", isDefaultShipping: false, isDefaultBilling: false, address: { fullName: "", company: "", line1: "", line2: "", city: "", state: "", postalCode: "", country: "", phone: "" } };

export function AddressBook({ addresses, countries }: { addresses: Saved[]; countries: Country[] }) {
  const [editing, setEditing] = useState<(Omit<Saved, "id"> & { id?: string }) | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const router = useRouter();

  if (editing)
    return (
      <form
        className="max-w-2xl space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await saveAddress(editing);
            if (!res.ok) { setErrors(res.fieldErrors ?? {}); return void toast.error(res.error); }
            toast.success("Address saved");
            setEditing(null);
            router.refresh();
          });
        }}
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="label" className="text-xs text-muted-foreground">Label (e.g. Home, Studio)</label>
          <input id="label" value={editing.label} onChange={(e) => setEditing({ ...editing, label: e.target.value })} className="h-11 border border-input bg-card px-3 text-sm" />
        </div>
        <AddressForm prefix="address" value={editing.address} onChange={(address) => setEditing({ ...editing, address })} countries={countries} errors={errors} />
        <div className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={editing.isDefaultShipping} onChange={(e) => setEditing({ ...editing, isDefaultShipping: e.target.checked })} className="accent-[var(--brand)]" /> Default shipping</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={editing.isDefaultBilling} onChange={(e) => setEditing({ ...editing, isDefaultBilling: e.target.checked })} className="accent-[var(--brand)]" /> Default billing</label>
        </div>
        <div className="flex gap-3">
          <Button type="submit" disabled={pending} className="rounded-none">Save address</Button>
          <Button type="button" variant="outline" className="rounded-none" onClick={() => setEditing(null)}>Cancel</Button>
        </div>
      </form>
    );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {addresses.map((a) => (
          <div key={a.id} className="border border-border bg-card p-5 text-sm">
            <p className="font-medium">{a.label || a.address.fullName}</p>
            <p className="mt-1 leading-6 text-muted-foreground">
              {a.address.fullName}<br />{a.address.line1}{a.address.line2 && `, ${a.address.line2}`}<br />{a.address.city}{a.address.state && `, ${a.address.state}`} {a.address.postalCode}<br />{countryName(a.address.country)}
            </p>
            <p className="mt-2 text-xs text-brand">{[a.isDefaultShipping && "Default shipping", a.isDefaultBilling && "Default billing"].filter(Boolean).join(" · ")}</p>
            <div className="mt-4 flex gap-4 text-xs">
              <button type="button" className="underline" onClick={() => setEditing(a)}>Edit</button>
              <button type="button" className="underline text-destructive" onClick={() => start(async () => { await deleteAddress(a.id); router.refresh(); })}>Delete</button>
            </div>
          </div>
        ))}
      </div>
      <Button className="rounded-none" onClick={() => { setErrors({}); setEditing({ ...blank, address: { ...blank.address } }); }}>Add address</Button>
    </div>
  );
}
