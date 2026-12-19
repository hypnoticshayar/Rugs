import type { Metadata } from "next";
import { getStoreSettings } from "@/lib/currency";
import { PageIntro } from "@/components/store/catalog-view";
import { ContactForm } from "@/components/store/contact-form";

export const metadata: Metadata = { title: "Contact Us", description: "Get in touch with TrueTuftedRugs about orders, custom rugs or trade enquiries." };

export default async function ContactPage() {
  const s = await getStoreSettings();
  return (
    <>
      <PageIntro eyebrow="We're here to help" title="Contact us" description="Questions about a rug, an order or a custom design? We usually reply within one business day." />
      <div className="container-page grid gap-12 pb-16 lg:grid-cols-[1fr_320px]">
        <ContactForm />
        <aside className="space-y-6 text-sm">
          {s.supportEmail && <div><p className="eyebrow mb-1">Email</p><a href={`mailto:${s.supportEmail}`} className="underline">{s.supportEmail}</a></div>}
          {s.supportPhone && <div><p className="eyebrow mb-1">Phone / WhatsApp</p><p>{s.supportPhone}</p></div>}
          {s.businessAddress && <div><p className="eyebrow mb-1">Studio</p><p className="whitespace-pre-line">{s.businessAddress}</p></div>}
        </aside>
      </div>
    </>
  );
}
