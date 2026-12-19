import type { Metadata } from "next";
import { db } from "@/lib/db";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { JsonLd } from "@/components/shared/json-ld";
import { PageIntro } from "@/components/store/catalog-view";

export const metadata: Metadata = { title: "FAQ", description: "Answers about our handmade rugs, custom orders, worldwide shipping, duties, payments and returns." };

export default async function FaqPage() {
  const items = await db.faqItem.findMany({ where: { published: true }, orderBy: [{ category: "asc" }, { sortOrder: "asc" }] });
  const groups = [...new Set(items.map((i) => i.category))];
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items.map((i) => ({ "@type": "Question", name: i.question, acceptedAnswer: { "@type": "Answer", text: i.answer } })) }} />
      <PageIntro eyebrow="Help" title="Frequently asked questions" />
      <div className="container-page max-w-3xl space-y-12 pb-16">
        {groups.map((g) => (
          <section key={g}>
            <h2 className="mb-2 text-2xl">{g}</h2>
            <Accordion type="multiple">
              {items.filter((i) => i.category === g).map((i) => (
                <AccordionItem key={i.id} value={i.id}>
                  <AccordionTrigger className="text-left text-[15px] hover:no-underline">{i.question}</AccordionTrigger>
                  <AccordionContent className="text-sm leading-6 text-foreground/80">{i.answer}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>
        ))}
      </div>
    </>
  );
}
