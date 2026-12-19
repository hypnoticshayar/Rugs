import Link from "next/link";
import { getStoreSettings } from "@/lib/currency";
import { NewsletterForm } from "@/components/store/newsletter-form";
import { BrandLogo } from "@/components/brand-logo";

const columns = [
  {
    title: "Shop",
    links: [
      ["/shop", "All rugs"],
      ["/shop?sort=newest", "New arrivals"],
      ["/shop?sort=best", "Best sellers"],
      ["/shop?sale=1", "Sale"],
      ["/custom-rugs", "Custom rugs"],
    ],
  },
  {
    title: "Help",
    links: [
      ["/track-order", "Track my order"],
      ["/shipping-policy", "Shipping"],
      ["/returns", "Returns & refunds"],
      ["/rug-care", "Rug care guide"],
      ["/faq", "FAQ"],
      ["/contact", "Contact us"],
    ],
  },
  {
    title: "Company",
    links: [
      ["/about", "About us"],
      ["/craftsmanship", "Our craftsmanship"],
      ["/privacy", "Privacy policy"],
      ["/terms", "Terms & conditions"],
    ],
  },
];

export async function SiteFooter() {
  const settings = await getStoreSettings();
  const social = (settings.social ?? {}) as Record<string, string>;
  const footer = (settings.footer ?? {}) as { tagline?: string };
  return (
    <footer className="theme-deep mt-24">
      <div className="container-page grid gap-12 py-16 lg:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="max-w-sm">
          <div className="flex items-center gap-4">
            <BrandLogo className="size-20" />
            <p className="font-display text-2xl tracking-[0.18em] uppercase">TrueTufted</p>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">{footer.tagline ?? "Hand-tufted rugs made by artisans in India, shipped worldwide."}</p>
          <p className="eyebrow mt-8 mb-3">Join our journal</p>
          <p className="mb-3 text-sm text-muted-foreground">New collections, studio stories and early access to sales. No spam.</p>
          <NewsletterForm />
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <p className="eyebrow mb-4">{col.title}</p>
            <ul className="space-y-2.5 text-sm">
              {col.links.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="text-foreground/80 hover:text-brand">{label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="container-page flex flex-col gap-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {settings.storeName}. Handmade in India.</p>
          <div className="flex gap-5">
            {Object.entries(social)
              .filter(([, url]) => url)
              .map(([name, url]) => (
                <a key={name} href={url} target="_blank" rel="noopener noreferrer" className="capitalize hover:text-foreground">{name}</a>
              ))}
          </div>
          <p>Secure payments · International cards accepted</p>
        </div>
      </div>
    </footer>
  );
}
