"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/store/checkout-form";
import { submitInquiry } from "@/app/actions/custom";
import { RugImage } from "@/components/store/rug-image";

type Props = { countries: { code: string; name: string }[]; shapes: string[]; materials: string[]; rooms: string[]; defaults: { fullName: string; email: string; notes: string } };

function Select({ label, value, onChange, options, required }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; required?: boolean }) {
  const id = label.replace(/\W+/g, "-").toLowerCase();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs text-muted-foreground">{label}{required && " *"}</label>
      <select id={id} value={value} required={required} onChange={(e) => onChange(e.target.value)} className="h-11 border border-input bg-card px-3 text-sm">
        <option value="">Select…</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

export function CustomRugForm({ countries, shapes, materials, rooms, defaults }: Props) {
  const [f, setF] = useState({
    fullName: defaults.fullName, email: defaults.email, phone: "", country: "", preferredSize: "", preferredShape: "", preferredMaterial: "",
    colorPreferences: "", designDescription: "", budgetRange: "", requiredBy: "", roomType: "", notes: defaults.notes, website: "",
  });
  const [images, setImages] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    if (images.length + files.length > 8) return void toast.error("You can attach up to 8 images.");
    setUploading(true);
    const body = new FormData();
    for (const file of Array.from(files)) body.append("file", file);
    const res = await fetch("/api/upload?kind=inquiry", { method: "POST", body });
    const data = await res.json();
    setUploading(false);
    if (!res.ok) return void toast.error(data.error ?? "Upload failed");
    setImages((imgs) => [...imgs, ...data.images.map((i: { url: string }) => i.url)]);
  };

  if (done)
    return (
      <div className="border border-border bg-card p-10 text-center">
        <p className="font-display text-3xl">Thank you!</p>
        <p className="mt-3 text-sm text-muted-foreground">Your request <strong className="text-foreground">{done}</strong> has been received. We&apos;ll be in touch within 2 business days.</p>
      </div>
    );

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await submitInquiry({ ...f, referenceImages: images });
          if (res.ok) setDone(res.data!.number);
          else { setErrors(res.fieldErrors ?? {}); toast.error(res.error); }
        });
      }}
    >
      <Field label="Full name" name="fullName" required value={f.fullName} onChange={(e) => set("fullName")(e.target.value)} error={errors.fullName} />
      <Field label="Email" name="email" type="email" required value={f.email} onChange={(e) => set("email")(e.target.value)} error={errors.email} />
      <Field label="Phone / WhatsApp" name="phone" type="tel" value={f.phone} onChange={(e) => set("phone")(e.target.value)} />
      <Select label="Country" required value={f.country} onChange={set("country")} options={countries.map((c) => ({ value: c.code, label: c.name }))} />
      <Field label="Preferred size (e.g. 7x9 ft or 210x270 cm)" name="preferredSize" value={f.preferredSize} onChange={(e) => set("preferredSize")(e.target.value)} />
      <Select label="Shape" value={f.preferredShape} onChange={set("preferredShape")} options={shapes.map((s) => ({ value: s, label: s }))} />
      <Select label="Material" value={f.preferredMaterial} onChange={set("preferredMaterial")} options={materials.map((s) => ({ value: s, label: s }))} />
      <Select label="Room" value={f.roomType} onChange={set("roomType")} options={rooms.map((s) => ({ value: s, label: s }))} />
      <Field label="Colour preferences" name="colorPreferences" value={f.colorPreferences} onChange={(e) => set("colorPreferences")(e.target.value)} className="sm:col-span-2" />
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <label htmlFor="design" className="text-xs text-muted-foreground">Describe your design *</label>
        <textarea id="design" required rows={5} value={f.designDescription} onChange={(e) => set("designDescription")(e.target.value)} className="border border-input bg-card p-3 text-sm" placeholder="Pattern, mood, references, logo, pile height…" />
        {errors.designDescription && <p className="text-xs text-destructive">{errors.designDescription}</p>}
      </div>
      <Select label="Budget range (USD)" value={f.budgetRange} onChange={set("budgetRange")} options={["Under $300", "$300–600", "$600–1,000", "$1,000–2,000", "$2,000+"].map((b) => ({ value: b, label: b }))} />
      <Field label="Needed by (optional)" name="requiredBy" type="date" value={f.requiredBy} onChange={(e) => set("requiredBy")(e.target.value)} />
      <div className="sm:col-span-2">
        <p className="mb-2 text-xs text-muted-foreground">Reference images (JPEG, PNG or WebP, max 8 MB each)</p>
        <div className="flex flex-wrap gap-3">
          {images.map((url) => (
            <div key={url} className="relative size-24 bg-muted">
              <RugImage src={url} alt="Reference" fill sizes="96px" />
              <button type="button" aria-label="Remove image" onClick={() => setImages(images.filter((i) => i !== url))} className="absolute top-1 right-1 bg-background p-0.5"><X className="size-3" /></button>
            </div>
          ))}
          <label className="flex size-24 cursor-pointer flex-col items-center justify-center gap-1 border border-dashed border-input text-xs text-muted-foreground hover:border-foreground">
            {uploading ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
            Add images
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => upload(e.target.files)} disabled={uploading} />
          </label>
        </div>
      </div>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <label htmlFor="notes" className="text-xs text-muted-foreground">Additional notes</label>
        <textarea id="notes" rows={3} value={f.notes} onChange={(e) => set("notes")(e.target.value)} className="border border-input bg-card p-3 text-sm" />
      </div>
      <input type="text" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set("website")(e.target.value)} className="hidden" aria-hidden />
      <Button type="submit" disabled={pending || uploading} className="h-12 rounded-none text-xs tracking-[0.2em] uppercase sm:col-span-2">{pending ? <Loader2 className="animate-spin" /> : "Send request"}</Button>
    </form>
  );
}
