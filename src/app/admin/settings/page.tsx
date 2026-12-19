import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { formatDateTime } from "@/lib/utils";
import { refreshCurrencyRates, saveCurrencyRate, saveStoreSettings, setUserRole } from "@/app/actions/admin/settings";
import { ActionButton, ActionForm } from "@/components/admin/action-form";
import { Field, PageHeader, Panel, Pill, Table, Td, inputCls, textareaCls } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Settings" };

function IntegrationRow({ name, ok, hint }: { name: string; ok: boolean; hint: string }) {
  return (
    <li className="flex items-start justify-between gap-4 py-2.5">
      <div><p className="text-sm font-medium">{name}</p><p className="text-xs text-muted-foreground">{hint}</p></div>
      <Pill tone={ok ? "good" : "warn"}>{ok ? "Credentials set" : "Not configured"}</Pill>
    </li>
  );
}

export default async function SettingsPage() {
  const [me, s, rates, staff] = await Promise.all([
    getCurrentUser(),
    db.storeSettings.findUniqueOrThrow({ where: { id: "store" } }),
    db.currencyRate.findMany({ orderBy: { code: "asc" } }),
    db.user.findMany({ where: { role: { in: ["STAFF", "ADMIN"] } }, orderBy: { role: "asc" }, select: { id: true, name: true, email: true, role: true, disabled: true, emailVerified: true } }),
  ]);
  const isAdmin = me?.role === "ADMIN";
  const env = (k: string) => Boolean(process.env[k]);
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description={isAdmin ? undefined : "Only administrators can change settings."} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Store">
          <fieldset disabled={!isAdmin}>
            <ActionForm action={saveStoreSettings}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Store name"><input name="storeName" defaultValue={s.storeName} className={inputCls} /></Field>
                <Field label="Base currency" hint="Fixed after launch; all prices are stored in it."><input value={s.baseCurrency} readOnly className={`${inputCls} bg-muted`} /></Field>
                <Field label="Support email"><input name="supportEmail" type="email" defaultValue={s.supportEmail ?? ""} className={inputCls} /></Field>
                <Field label="Support phone"><input name="supportPhone" defaultValue={s.supportPhone ?? ""} className={inputCls} /></Field>
                <Field label="Business address" className="sm:col-span-2"><textarea name="businessAddress" rows={2} defaultValue={s.businessAddress ?? ""} className={textareaCls} /></Field>
                <Field label="Ships from (country code)"><input name="originCountry" defaultValue={s.originCountry} maxLength={2} className={inputCls} /></Field>
                <Field label="Default low-stock threshold"><input name="lowStockDefault" type="number" min={0} defaultValue={s.lowStockDefault} className={inputCls} /></Field>
                <Field label="Unpaid checkout hold (minutes)" hint="Stock is reserved this long before the order expires."><input name="pendingOrderTtlMin" type="number" min={15} max={1440} defaultValue={s.pendingOrderTtlMin} className={inputCls} /></Field>
              </div>
            </ActionForm>
          </fieldset>
        </Panel>

        <Panel title="Integrations" action={<span className="text-xs text-muted-foreground">Read from environment variables</span>}>
          <ul className="divide-y divide-border">
            <IntegrationRow name="Razorpay payments" ok={env("RAZORPAY_KEY_ID") && env("RAZORPAY_KEY_SECRET")} hint={env("RAZORPAY_WEBHOOK_SECRET") ? "Webhook secret set" : "Set RAZORPAY_WEBHOOK_SECRET for webhooks"} />
            <IntegrationRow name="Stripe payments" ok={env("STRIPE_SECRET_KEY")} hint={env("STRIPE_WEBHOOK_SECRET") ? "Webhook secret set" : "Set STRIPE_WEBHOOK_SECRET for webhooks"} />
            <IntegrationRow name="Cloudinary images" ok={env("CLOUDINARY_CLOUD_NAME") && env("CLOUDINARY_API_KEY") && env("CLOUDINARY_API_SECRET")} hint="Required for uploads in production" />
            <IntegrationRow name="Resend email" ok={env("RESEND_API_KEY") && env("EMAIL_FROM")} hint="Without it, emails are only logged to the server console" />
            <IntegrationRow name="Google sign-in" ok={env("GOOGLE_CLIENT_ID") && env("GOOGLE_CLIENT_SECRET")} hint="Optional" />
            <IntegrationRow name="Upstash rate limiting" ok={env("UPSTASH_REDIS_REST_URL") && env("UPSTASH_REDIS_REST_TOKEN")} hint="Recommended on serverless; falls back to in-memory" />
            <IntegrationRow name="Order expiry cron" ok={env("CRON_SECRET")} hint="Protects /api/cron/expire-orders" />
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">“Credentials set” means the variables exist — verify each integration with a test transaction or email before launch.</p>
        </Panel>
      </div>

      <Panel title={`Currencies · base ${s.baseCurrency}`} action={isAdmin && <ActionButton action={refreshCurrencyRates}>Fetch latest rates</ActionButton>}>
        <p className="mb-4 text-xs text-muted-foreground">Rate = units of the currency per 1 {s.baseCurrency}. Customers are charged in their selected currency at the rate saved on their order; later changes never alter existing orders. Your payment provider must support each enabled currency.</p>
        <Table head={["Code", "Symbol", "Rate", "Enabled", "Updated", ""]}>
          {rates.map((r) => (
            <tr key={r.code}>
              <Td>{r.code}</Td>
              <Td>{r.symbol}</Td>
              <Td className="tabular-nums">{Number(r.rate).toFixed(4)}</Td>
              <Td>{r.enabled ? "Yes" : "No"}</Td>
              <Td className="text-xs text-muted-foreground">{formatDateTime(r.updatedAt)}</Td>
              <Td>
                {isAdmin && (
                  <ActionForm action={saveCurrencyRate} submitLabel="Save" submitVariant="outline" className="flex items-center gap-2 space-y-0 [&>div]:contents">
                    <input type="hidden" name="code" value={r.code} />
                    <input name="symbol" defaultValue={r.symbol} aria-label="Symbol" className={`${inputCls} w-14`} />
                    <input name="rate" defaultValue={r.rate.toString()} aria-label="Rate" className={`${inputCls} w-28`} />
                    <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="enabled" defaultChecked={r.enabled} />On</label>
                  </ActionForm>
                )}
              </Td>
            </tr>
          ))}
        </Table>
        {isAdmin && (
          <ActionForm action={saveCurrencyRate} submitLabel="Add currency" resetOnSuccess className="mt-4 flex flex-wrap items-end gap-2 space-y-0 [&>div]:contents">
            <Field label="Code"><input name="code" maxLength={3} required className={`${inputCls} w-20 uppercase`} /></Field>
            <Field label="Symbol"><input name="symbol" required className={`${inputCls} w-16`} /></Field>
            <Field label="Rate"><input name="rate" required className={`${inputCls} w-28`} /></Field>
            <label className="flex h-9 items-center gap-1 text-sm"><input type="checkbox" name="enabled" defaultChecked />Enabled</label>
          </ActionForm>
        )}
      </Panel>

      <Panel title="Staff & roles">
        <p className="mb-4 text-xs text-muted-foreground">Staff can manage orders, catalogue, marketing and content. Administrators can also issue refunds, change settings and manage staff.</p>
        <Table head={["Name", "Email", "Role", "Status"]}>
          {staff.map((u) => (
            <tr key={u.id}>
              <Td>{u.name}</Td>
              <Td>{u.email}</Td>
              <Td><Pill tone={u.role === "ADMIN" ? "info" : "neutral"}>{u.role.toLowerCase()}</Pill></Td>
              <Td>{u.disabled ? "Disabled" : u.emailVerified ? "Active" : "Unverified"}</Td>
            </tr>
          ))}
        </Table>
        {isAdmin && (
          <ActionForm action={setUserRole} submitLabel="Update role" className="mt-4 flex flex-wrap items-end gap-2 space-y-0 [&>div]:contents">
            <Field label="Account email"><input name="email" type="email" required className={`${inputCls} w-64`} /></Field>
            <Field label="Role">
              <select name="role" className={inputCls} defaultValue="STAFF"><option value="STAFF">Staff</option><option value="ADMIN">Admin</option><option value="CUSTOMER">Customer (remove access)</option></select>
            </Field>
          </ActionForm>
        )}
      </Panel>
    </div>
  );
}
