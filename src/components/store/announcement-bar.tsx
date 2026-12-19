import Link from "next/link";
import { db } from "@/lib/db";

export async function AnnouncementBar() {
  const now = new Date();
  const [banner, campaign] = await Promise.all([
    db.banner.findFirst({
      where: { placement: "ANNOUNCEMENT", active: true, OR: [{ startsAt: null }, { startsAt: { lte: now } }], AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }] },
      orderBy: { sortOrder: "asc" },
    }),
    db.saleCampaign.findFirst({
      where: { status: { in: ["ACTIVE", "SCHEDULED"] }, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }], promoMessage: { not: null } },
      orderBy: { startsAt: "desc" },
    }),
  ]);
  const messages = [
    campaign ? { text: campaign.promoMessage!, href: `/sale/${campaign.slug}` } : null,
    banner ? { text: banner.title, href: banner.ctaHref } : null,
  ].filter(Boolean) as { text: string; href: string | null }[];
  if (!messages.length) return null;
  return (
    <div className="bg-brand-logo text-[#0b3b3c] font-medium">
      <div className="container-page flex min-h-9 flex-wrap items-center justify-center gap-x-8 gap-y-1 py-2 text-center text-[11px] tracking-[0.18em] uppercase">
        {messages.map((m) =>
          m.href ? (
            <Link key={m.text} href={m.href} className="hover:underline">{m.text}</Link>
          ) : (
            <span key={m.text}>{m.text}</span>
          ),
        )}
      </div>
    </div>
  );
}
