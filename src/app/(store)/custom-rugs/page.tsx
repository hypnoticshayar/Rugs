import type { Metadata } from "next";
import { COUNTRIES } from "@/lib/countries";
import { RUG_MATERIALS, RUG_SHAPES, ROOMS } from "@/lib/constants";
import { getCurrentUser } from "@/lib/session";
import { RugImage } from "@/components/store/rug-image";
import { CustomRugForm } from "@/components/store/custom-rug-form";

export const metadata: Metadata = {
  title: "Custom Rugs — Made to Your Size & Design",
  description: "Request a custom hand-tufted rug: any size, shape, colour or design, made by artisans in India and shipped worldwide.",
  alternates: { canonical: "/custom-rugs" },
};

export default async function CustomRugsPage({ searchParams }: PageProps<"/custom-rugs">) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  return (
    <>
      <section className="container-page grid gap-12 py-16 lg:grid-cols-2 lg:items-center">
        <div>
          <p className="eyebrow mb-4">Custom rugs</p>
          <h1 className="text-5xl leading-tight">A rug made only for your space</h1>
          <p className="mt-6 max-w-lg text-[15px] leading-7 text-foreground/80">
            Tell us about your room, the size you need and the feeling you want. Our design team prepares artwork and a quotation — once you approve, our artisans hand-tuft your rug.
          </p>
          <ol className="mt-8 grid gap-4 text-sm sm:grid-cols-2">
            {["Share your idea & references", "Receive design & quotation", "Approve and pay securely", "Hand-tufted & shipped to you"].map((s, i) => (
              <li key={s} className="flex gap-3"><span className="font-display text-2xl text-brand">0{i + 1}</span><span className="pt-1.5">{s}</span></li>
            ))}
          </ol>
        </div>
        <div className="relative aspect-[5/4] bg-muted"><RugImage src="/placeholders/geometric-arches.svg" alt="Custom rug illustration" fill sizes="50vw" priority /></div>
      </section>
      <section className="container-page max-w-3xl pb-16">
        <h2 className="mb-8 text-3xl">Request a quote</h2>
        <CustomRugForm
          countries={COUNTRIES.map((c) => ({ code: c.code, name: c.name }))}
          shapes={[...RUG_SHAPES]}
          materials={[...RUG_MATERIALS]}
          rooms={[...ROOMS]}
          defaults={{ fullName: user?.name ?? "", email: user?.email ?? "", notes: typeof sp.product === "string" ? `Custom size of: ${sp.product}` : "" }}
        />
      </section>
    </>
  );
}
