import "server-only";
import { db } from "@/lib/db";
import { adminRecipients, sendEmail } from "@/lib/email/send";
import { templates } from "@/lib/email/templates";
import { absoluteUrl } from "@/lib/utils";

export type AdminNotificationType =
  | "NEW_ORDER"
  | "NEW_CUSTOMER"
  | "LOW_INVENTORY"
  | "CUSTOM_REQUEST"
  | "PAYMENT_FAILED"
  | "REFUND_REQUEST"
  | "REVIEW";

/** Records an in-app admin notification and emails ADMIN_NOTIFICATION_EMAILS. Never throws. */
export async function notifyAdmins(
  type: AdminNotificationType,
  title: string,
  details: string[] = [],
  link?: string,
  { email = true }: { email?: boolean } = {},
) {
  try {
    await db.adminNotification.create({ data: { type, title, body: details.join("\n"), link } });
    const to = adminRecipients();
    if (email && to.length) {
      const t = templates.adminAlert(title, details, link ? absoluteUrl(link) : undefined);
      await sendEmail({ to, ...t });
    }
  } catch (err) {
    console.error("[notify] failed", err);
  }
}
