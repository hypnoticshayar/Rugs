"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { f } from "@/lib/admin-form";
import { logAdmin } from "@/lib/audit";
import { UserFacingError } from "@/lib/action";
import { guarded, idSchema, parseForm } from "./_guard";
import { HOMEPAGE_TOGGLES } from "@/lib/admin-content";

const bannerSchema = z.object({
  id: f.optStr(64),
  placement: z.enum(["HERO", "PROMO", "ANNOUNCEMENT"]),
  title: f.str(200).pipe(z.string().min(1, "Title is required")),
  subtitle: f.optStr(400),
  imageUrl: f.optImage(),
  ctaLabel: f.optStr(60),
  ctaHref: f.optHref(),
  active: f.bool(),
  sortOrder: f.int(0, 1000).default(0),
  startsAt: f.optDate(),
  endsAt: f.optDate(),
});

export async function saveBanner(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(bannerSchema, fd);
    if (!p.ok) return p.result;
    const { id, ...d } = p.data;
    if (d.startsAt && d.endsAt && d.endsAt <= d.startsAt) throw new UserFacingError("End must be after start.");
    const saved = id ? await db.banner.update({ where: { id }, data: d }) : await db.banner.create({ data: d });
    await logAdmin(user.id, id ? "banner.update" : "banner.create", "Banner", saved.id, { title: d.title });
    return { ok: true, message: "Banner saved" };
  });
}

export async function deleteBanner(id: string) {
  return guarded(async (user) => {
    await db.banner.delete({ where: { id } });
    await logAdmin(user.id, "banner.delete", "Banner", id);
    return { ok: true, message: "Banner deleted" };
  });
}

const pageSchema = z.object({
  id: idSchema,
  title: f.str(200).pipe(z.string().min(1)),
  body: f.text(100_000),
  seoTitle: f.optStr(160),
  seoDescription: f.optStr(320),
  published: f.bool(),
});

export async function savePage(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(pageSchema, fd);
    if (!p.ok) return p.result;
    const { id, ...d } = p.data;
    await db.pageContent.update({ where: { id }, data: d });
    await logAdmin(user.id, "page.update", "PageContent", id, { title: d.title });
    return { ok: true, message: "Page saved" };
  });
}

const faqSchema = z.object({
  id: f.optStr(64),
  question: f.str(300).pipe(z.string().min(3)),
  answer: f.str(5000).pipe(z.string().min(1)),
  category: f.str(60).default("General"),
  sortOrder: f.int(0, 1000).default(0),
  published: f.bool(),
});

export async function saveFaq(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(faqSchema, fd);
    if (!p.ok) return p.result;
    const { id, ...d } = p.data;
    const saved = id ? await db.faqItem.update({ where: { id }, data: d }) : await db.faqItem.create({ data: d });
    await logAdmin(user.id, id ? "faq.update" : "faq.create", "FaqItem", saved.id);
    return { ok: true, message: "FAQ saved" };
  });
}

export async function deleteFaq(id: string) {
  return guarded(async (user) => {
    await db.faqItem.delete({ where: { id } });
    await logAdmin(user.id, "faq.delete", "FaqItem", id);
    return { ok: true, message: "FAQ deleted" };
  });
}

const testimonialSchema = z.object({
  id: f.optStr(64),
  author: f.str(120).pipe(z.string().min(1)),
  location: f.optStr(120),
  body: f.str(2000).pipe(z.string().min(5)),
  rating: f.int(1, 5),
  published: f.bool(),
  sortOrder: f.int(0, 1000).default(0),
  confirm: f.bool(),
});

export async function saveTestimonial(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(testimonialSchema, fd);
    if (!p.ok) return p.result;
    const { id, confirm, ...d } = p.data;
    if (!confirm) throw new UserFacingError("Confirm this testimonial comes from a real customer.");
    const saved = id ? await db.testimonial.update({ where: { id }, data: d }) : await db.testimonial.create({ data: d });
    await logAdmin(user.id, id ? "testimonial.update" : "testimonial.create", "Testimonial", saved.id);
    return { ok: true, message: "Testimonial saved" };
  });
}

export async function deleteTestimonial(id: string) {
  return guarded(async (user) => {
    await db.testimonial.delete({ where: { id } });
    await logAdmin(user.id, "testimonial.delete", "Testimonial", id);
    return { ok: true, message: "Testimonial deleted" };
  });
}


const homepageSchema = z.object({
  heroTitle: f.str(200),
  heroSubtitle: f.str(500),
  heritageTitle: f.str(200),
  heritageBody: f.str(3000),
  footerTagline: f.optStr(300),
  instagram: f.optHref(),
  etsy: f.optHref(),
  pinterest: f.optHref(),
  facebook: f.optHref(),
  ...Object.fromEntries(HOMEPAGE_TOGGLES.map(([k]) => [k, f.bool()])),
});

export async function saveHomepage(fd: FormData) {
  return guarded(async (user) => {
    const p = parseForm(homepageSchema, fd);
    if (!p.ok) return p.result;
    const d = p.data as z.infer<typeof homepageSchema> & Record<string, unknown>;
    const homepage: Record<string, unknown> = { heroTitle: d.heroTitle, heroSubtitle: d.heroSubtitle, heritageTitle: d.heritageTitle, heritageBody: d.heritageBody };
    for (const [k] of HOMEPAGE_TOGGLES) homepage[k] = Boolean(d[k]);
    const social = Object.fromEntries((["instagram", "etsy", "pinterest", "facebook"] as const).filter((k) => d[k]).map((k) => [k, d[k] as string]));
    await db.storeSettings.update({ where: { id: "store" }, data: { homepage: homepage as never, social, footer: { tagline: d.footerTagline ?? "" } } });
    await logAdmin(user.id, "homepage.update", "StoreSettings", "store");
    return { ok: true, message: "Homepage & footer saved" };
  });
}
