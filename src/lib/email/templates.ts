/** Branded, table-based email templates (inline styles for client compatibility). */
import { absoluteUrl } from "@/lib/utils";

const C = { ink: "#0b3b3c", muted: "#4d6f6d", line: "#cfe6e3", cream: "#e6f4f2", accent: "#0b7470" };

export function escapeHtml(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function layout(title: string, body: string, preheader = ""): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:${C.cream};font-family:Georgia,'Times New Roman',serif;color:${C.ink}">
<span style="display:none;max-height:0;overflow:hidden">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.cream};padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${C.line}">
<tr><td style="padding:28px 36px;border-bottom:1px solid ${C.line};text-align:center">
<a href="${absoluteUrl("/")}" style="text-decoration:none;color:${C.ink};font-size:22px;letter-spacing:4px;text-transform:uppercase"><img src="${absoluteUrl("/brand/logo-256.png")}" width="88" height="88" alt="TrueTuftedRugs" style="display:block;margin:0 auto 12px;border-radius:50%;border:0">TrueTuftedRugs</a>
<div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:2px;color:${C.muted};margin-top:6px;text-transform:uppercase">Handcrafted in India</div>
</td></tr>
<tr><td style="padding:36px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:${C.ink}">${body}</td></tr>
<tr><td style="padding:24px 36px;border-top:1px solid ${C.line};font-family:Arial,sans-serif;font-size:12px;color:${C.muted};text-align:center">
Questions? Simply reply to this email or visit <a href="${absoluteUrl("/contact")}" style="color:${C.accent}">our contact page</a>.<br>
© ${new Date().getFullYear()} TrueTuftedRugs · Hand-tufted rugs made by artisans in India
</td></tr></table></td></tr></table></body></html>`;
}

function button(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0"><tr><td style="background:${C.accent}">
<a href="${href}" style="display:inline-block;padding:14px 28px;color:#fffdf9;text-decoration:none;font-size:13px;letter-spacing:2px;text-transform:uppercase">${escapeHtml(label)}</a></td></tr></table>`;
}

function heading(text: string): string {
  return `<h1 style="font-family:Georgia,serif;font-weight:normal;font-size:26px;margin:0 0 16px">${escapeHtml(text)}</h1>`;
}

export interface EmailOrderLine {
  name: string;
  variant?: string | null;
  quantity: number;
  total: string;
}

export interface EmailOrderSummary {
  number: string;
  lines: EmailOrderLine[];
  subtotal: string;
  discount?: string | null;
  shipping: string;
  tax?: string | null;
  total: string;
  url: string;
  dutiesNote?: string | null;
}

function orderTable(o: EmailOrderSummary): string {
  const rows = o.lines
    .map(
      (l) => `<tr><td style="padding:10px 0;border-bottom:1px solid ${C.line}">${escapeHtml(l.name)}${
        l.variant ? `<br><span style="color:${C.muted};font-size:13px">${escapeHtml(l.variant)}</span>` : ""
      } × ${l.quantity}</td><td style="padding:10px 0;border-bottom:1px solid ${C.line};text-align:right">${escapeHtml(l.total)}</td></tr>`,
    )
    .join("");
  const row = (label: string, value: string, bold = false) =>
    `<tr><td style="padding:6px 0;${bold ? "font-weight:bold" : `color:${C.muted}`}">${label}</td><td style="padding:6px 0;text-align:right;${bold ? "font-weight:bold" : ""}">${escapeHtml(value)}</td></tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin:16px 0">${rows}
${row("Subtotal", o.subtotal)}${o.discount ? row("Discount", `−${o.discount}`) : ""}${row("Shipping", o.shipping)}${o.tax ? row("Tax", o.tax) : ""}${row("Total", o.total, true)}</table>
${o.dutiesNote ? `<p style="font-size:13px;color:${C.muted}">${escapeHtml(o.dutiesNote)}</p>` : ""}`;
}

export const templates = {
  verifyEmail(name: string, url: string) {
    return {
      subject: "Verify your email — TrueTuftedRugs",
      html: layout(
        "Verify your email",
        `${heading(`Welcome, ${name}`)}<p>Thank you for creating an account. Please confirm your email address to activate it.</p>${button(url, "Verify email")}<p style="font-size:13px;color:${C.muted}">This link expires in 1 hour. If you didn't create an account, you can ignore this email.</p>`,
        "Confirm your email address",
      ),
    };
  },
  welcome(name: string) {
    return {
      subject: "Welcome to TrueTuftedRugs",
      html: layout(
        "Welcome",
        `${heading(`Welcome, ${name}`)}<p>Your account is ready. You can now save rugs to your wishlist, track orders and check out faster.</p>${button(absoluteUrl("/shop"), "Explore the collection")}`,
      ),
    };
  },
  resetPassword(name: string, url: string) {
    return {
      subject: "Reset your password — TrueTuftedRugs",
      html: layout(
        "Reset password",
        `${heading("Reset your password")}<p>Hi ${escapeHtml(name)}, we received a request to reset your password.</p>${button(url, "Choose a new password")}<p style="font-size:13px;color:${C.muted}">This link expires in 1 hour. If you didn't request this, no action is needed.</p>`,
      ),
    };
  },
  changeEmail(name: string, newEmail: string, url: string) {
    return {
      subject: "Confirm your email change — TrueTuftedRugs",
      html: layout(
        "Confirm email change",
        `${heading("Confirm email change")}<p>Hi ${escapeHtml(name)}, a request was made to change your account email to <strong>${escapeHtml(newEmail)}</strong>.</p>${button(url, "Approve change")}<p style="font-size:13px;color:${C.muted}">If this wasn't you, please reset your password immediately.</p>`,
      ),
    };
  },
  orderConfirmation(o: EmailOrderSummary) {
    return {
      subject: `Order ${o.number} confirmed — TrueTuftedRugs`,
      html: layout(
        "Order confirmed",
        `${heading("Thank you for your order")}<p>We've received your payment for order <strong>${escapeHtml(o.number)}</strong>. Our artisans will begin work shortly, and we'll keep you updated at every stage.</p>${orderTable(o)}${button(o.url, "View your order")}`,
        `Order ${o.number} confirmed`,
      ),
    };
  },
  orderStatus(number: string, statusLabel: string, message: string | null, url: string, tracking?: { carrier: string; number: string; url?: string | null } | null) {
    const trackingHtml = tracking
      ? `<p style="padding:16px;background:${C.cream};border:1px solid ${C.line}"><strong>Carrier:</strong> ${escapeHtml(tracking.carrier)}<br><strong>Tracking number:</strong> ${escapeHtml(tracking.number)}${
          tracking.url ? `<br><a href="${escapeHtml(tracking.url)}" style="color:${C.accent}">Track your shipment</a>` : ""
        }</p>`
      : "";
    return {
      subject: `Order ${number}: ${statusLabel}`,
      html: layout(
        statusLabel,
        `${heading(statusLabel)}<p>There's an update on your order <strong>${escapeHtml(number)}</strong>.</p>${message ? `<p>${escapeHtml(message)}</p>` : ""}${trackingHtml}${button(url, "Track your order")}`,
        `Your order is now: ${statusLabel}`,
      ),
    };
  },
  refund(number: string, amount: string, url: string) {
    return {
      subject: `Refund issued for order ${number}`,
      html: layout(
        "Refund issued",
        `${heading("Your refund is on its way")}<p>We've issued a refund of <strong>${escapeHtml(amount)}</strong> for order <strong>${escapeHtml(number)}</strong>. Depending on your bank it can take 5–10 business days to appear on your statement.</p>${button(url, "View order")}`,
      ),
    };
  },
  customQuote(name: string, quoteNumber: string, title: string, price: string, expires: string, url: string) {
    return {
      subject: `Your custom rug quote ${quoteNumber}`,
      html: layout(
        "Custom rug quote",
        `${heading("Your custom rug quote")}<p>Hi ${escapeHtml(name)}, thank you for your patience. We've prepared a quotation for <strong>${escapeHtml(title)}</strong>.</p><p style="font-size:20px">${escapeHtml(price)}</p><p style="font-size:13px;color:${C.muted}">This quote is valid until ${escapeHtml(expires)}.</p>${button(url, "Review & accept quote")}`,
      ),
    };
  },
  inquiryReceived(name: string, number: string) {
    return {
      subject: `We received your custom rug request (${number})`,
      html: layout(
        "Request received",
        `${heading("Thank you for your request")}<p>Hi ${escapeHtml(name)}, we've received your custom rug request <strong>${escapeHtml(number)}</strong>. Our design team will review it and get back to you within 2 business days.</p>`,
      ),
    };
  },
  adminAlert(title: string, lines: string[], link?: string) {
    return {
      subject: `[TrueTuftedRugs] ${title}`,
      html: layout(title, `${heading(title)}${lines.map((l) => `<p style="margin:4px 0">${escapeHtml(l)}</p>`).join("")}${link ? button(link, "Open in admin") : ""}`),
    };
  },
};
