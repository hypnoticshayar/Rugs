# TrueTuftedRugs — international ecommerce platform

A database-backed store for hand-tufted rugs. It has four parts:

- **Storefront:** catalogue, filters, sale campaigns, multi-currency pricing, cart, checkout, and order tracking.
- **Customer account:** orders, addresses, wishlist, and reviews.
- **Custom rug flow:** customers send a request, staff reply with a quote, and the customer pays online.
- **Admin dashboard (`/admin`):** orders and fulfilment, products, inventory, discounts, coupons, campaigns, customers, reviews, shipping and tax, content, analytics with CSV export, settings, and an audit log.

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack), React 19, TypeScript |
| UI | Tailwind CSS v4, shadcn/ui (Radix), Lucide icons, Recharts |
| Database | PostgreSQL + Prisma 7 (`@prisma/adapter-pg`) |
| Auth | Better Auth: email/password with verification, password reset, optional Google, roles `CUSTOMER` / `STAFF` / `ADMIN` |
| Payments | Razorpay (primary, international cards), Stripe Checkout (optional). Both have signed webhooks. |
| Images | Cloudinary (signed server-side uploads) |
| Email | Resend (REST API) |
| Hosting | Vercel (+ Vercel Cron) |

---

## Contents

1. [Installation](#1-installation)
2. [Environment variables](#2-environment-variables)
3. [Database setup](#3-database-setup)
4. [Migrations](#4-migrations)
5. [Seed data](#5-seed-data)
6. [Admin account creation](#6-admin-account-creation)
7. [Payment gateway setup](#7-payment-gateway-setup)
8. [Image storage](#8-image-storage)
9. [Email](#9-email)
10. [Shipping, tax & duties](#10-shipping-tax--duties)
11. [Local development](#11-local-development)
12. [Production deployment (Vercel)](#12-production-deployment-vercel)
13. [How the important rules are enforced](#13-how-the-important-rules-are-enforced)
14. [Testing](#14-testing)
15. [Project structure](#15-project-structure)
16. [Launch checklist](#16-launch-checklist)

---

## 1. Installation

Requirements:

- Node.js 20.9 or newer (developed on Node 24).
- npm.
- A PostgreSQL 14+ database.

```bash
npm install          # also runs `prisma generate` (postinstall)
cp .env.example .env # then fill in the values (section 2)
```

## 2. Environment variables

Every variable is documented inline in [`.env.example`](.env.example).

- In development, values go in `.env`. That file is git-ignored.
- In production, set them in **Vercel → Project → Settings → Environment Variables**.
- No secret is stored in source code.

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | ✅ | Public site URL, used for emails, redirects and the sitemap |
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `SHADOW_DATABASE_URL` | dev only | For `prisma migrate dev` when the DB user cannot create databases |
| `BETTER_AUTH_SECRET` | ✅ | Session signing secret. Generate with `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | ✅ | Same as the site URL |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | optional | Google sign-in. The button appears only when both are set |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | ✅ (or Stripe) | Razorpay payments |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | optional | Stripe Checkout |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` / `CLOUDINARY_FOLDER` | ✅ in prod | Image uploads |
| `RESEND_API_KEY` / `EMAIL_FROM` / `EMAIL_REPLY_TO` | ✅ in prod | Transactional email |
| `ADMIN_NOTIFICATION_EMAILS` | recommended | Comma-separated staff inboxes for alerts |
| `CRON_SECRET` | ✅ | Protects the order-expiry cron endpoint |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | recommended | Shared rate limiting on serverless |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | setup only | First admin account (section 6) |
| `SEED_SAMPLE_DATA` | setup only | `false` when seeding production (section 5) |

**Settings → Integrations** in the admin shows which integrations have their variables set. That only confirms the variables exist. Verify each integration with a real test before launch.

## 3. Database setup

Any hosted PostgreSQL works, for example Neon, Supabase, Vercel Postgres, AWS RDS, or Railway. Steps:

1. Create a database and copy its connection string into `DATABASE_URL`. Hosted providers usually need `?sslmode=require`.
2. On serverless, use the provider's **pooled** connection string. Neon and Supabase both provide one.

For a zero-install local database, Prisma ships a local Postgres:

```bash
npx prisma dev            # starts a local Postgres and prints connection URLs
# Put the printed URL in DATABASE_URL, and a second instance's URL in SHADOW_DATABASE_URL.
```

## 4. Migrations

Migrations live in `prisma/migrations`. The schema is `prisma/schema.prisma`, and `prisma.config.ts` wires in the environment variables.

```bash
npm run db:migrate   # development: create/apply migrations (prisma migrate dev)
npm run db:deploy    # production/CI: apply pending migrations only (prisma migrate deploy)
npm run db:studio    # browse data
```

To change the schema:

1. Edit `schema.prisma`.
2. Run `npm run db:migrate -- --name what_changed`.
3. Commit the generated migration folder.

## 5. Seed data

```bash
npm run db:seed
```

The seed is idempotent, so it is safe to run again. It creates:

- **Always:**
  - Store settings and homepage text.
  - Currencies: USD base, plus INR, EUR, GBP, CAD, AUD and AED.
  - Categories.
  - Shipping profiles and international shipping zones.
  - CMS pages: about, craftsmanship, rug care and policies. The policy pages are marked as templates for you to review.
  - FAQs.
  - The admin account, if `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set.
- **Only when `SEED_SAMPLE_DATA=true`** (the default outside production):
  - 10 **sample** products using abstract placeholder artwork. They are not photos and don't represent real products.
  - Demo coupons: `WELCOME10`, `RUG20` and `FREESHIP`.
  - A demo "Winter Geometric Sale".

Delete or replace the samples before launch. No reviews or testimonials are seeded: those must come from real customers.

For a **production** database:

```bash
SEED_SAMPLE_DATA=false npm run db:seed
```

**Importing your Etsy listings:**

1. On Etsy, go to **Shop Manager → Settings → Options → Download Data** and download the listings CSV.
2. In the admin, go to **Admin → Products → Import from Etsy** and upload it.

Each listing becomes a **draft** product with its real photos, price, quantity, tags and materials. Review each draft, set sizes and prices for any variations, then publish.

## 6. Admin account creation

The admin lives at **`/admin`**. Signed-out visitors are sent to `/login`. Signed-in customers get a 404, so the admin area is never revealed to them.

Create the first administrator with either method:

```bash
# A: via the seed (reads ADMIN_EMAIL / ADMIN_PASSWORD from the environment)
npm run db:seed

# B: dedicated script, safe for production
npm run admin:create -- --email you@yourdomain.com --name "Your Name"
#   Uses ADMIN_PASSWORD if set; otherwise generates a strong password and prints it once.
#   If the account already exists it is promoted to ADMIN (password unchanged).
```

After that, manage staff in **Admin → Settings → Staff & roles**. Only admins can do this.

- **Staff** can manage orders, the catalogue, inventory, marketing, content, reviews and custom requests.
- **Admin** can additionally issue refunds, change store settings and currencies, and manage staff.

Changing a role signs that user out everywhere.

Remove `ADMIN_PASSWORD` from the environment once the account exists. Change the password from **Account → Profile**.

## 7. Payment gateway setup

Card data never touches this server. Customers pay in Razorpay Checkout or on a Stripe-hosted page.

An order becomes **paid only after server-side verification**, never because the customer reached the success page:

- **Razorpay:**
  1. Verify the HMAC checkout signature.
  2. Fetch the payment from the Razorpay API.
  3. Capture it if it is only authorised.
  4. Compare the amount and currency with the order.
- **Stripe:** handled by the `checkout.session.completed` webhook, whose signature is verified.

### Razorpay (primary)

1. Create keys in **Dashboard → Account & Settings → API Keys**. Use test-mode keys first.
2. Ask Razorpay to enable **International Payments**. This is needed for foreign cards and non-INR currencies. Also confirm that every currency enabled in **Admin → Settings → Currencies** is supported on your account.
3. Add a webhook in **Dashboard → Webhooks**:
   - **URL:** `https://YOUR-DOMAIN/api/webhooks/razorpay`
   - **Secret:** any long random string. Put it in `RAZORPAY_WEBHOOK_SECRET`.
   - **Events:** `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`.
4. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`.

### Stripe (optional second option)

1. Set `STRIPE_SECRET_KEY`.
2. Add an endpoint in **Developers → Webhooks**:
   - **URL:** `https://YOUR-DOMAIN/api/webhooks/stripe`
   - **Events:** `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `refund.created`, `refund.updated`.
3. Put the signing secret in `STRIPE_WEBHOOK_SECRET`.

To test webhooks locally:

```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

Checkout offers only the providers whose credentials are configured. In development with no provider configured, checkout explains that payments are not configured. There is **no mock payment mode**.

**Refunds** are issued from **Admin → Orders → (order) → Issue a refund**, by admins only.

- They go through the provider's API, full or partial, and can optionally restock items.
- Each refund is recorded as pending and finalised by the refund webhooks.
- If a refund fails at the provider, the order totals are rolled back.

## 8. Image storage

Product, category, banner and custom-request images go to **Cloudinary**:

1. Create a Cloudinary account.
2. Copy the cloud name, API key and API secret into the `CLOUDINARY_*` variables.
3. Optionally set `CLOUDINARY_FOLDER`.

Uploads are protected as follows:

- Each upload is **signed on the server**.
- The image type is checked by its magic bytes. Only JPEG, PNG, WebP and AVIF are accepted.
- Files are limited to 8 MB.
- Uploads are restricted to staff. The custom-request form is the exception: it is public but rate-limited.

In development without Cloudinary, files are written to `public/uploads/` (git-ignored). In production, uploads fail with a clear error until Cloudinary is configured.

Images are served through `next/image` for `res.cloudinary.com` and `i.etsystatic.com` (Etsy-imported photos). Use only real photographs of your own rugs.

## 9. Email

Transactional email is sent through **Resend**:

1. Verify your domain in Resend.
2. Set `RESEND_API_KEY`.
3. Set `EMAIL_FROM`, for example `TrueTuftedRugs <orders@yourdomain.com>`, and optionally `EMAIL_REPLY_TO`.

Without `RESEND_API_KEY`, emails are printed to the server log instead of sent. This is useful for testing the sign-up verification link locally.

Emails sent:

- Email verification and welcome.
- Password reset and change of email.
- Order confirmation.
- Status updates, with tracking when shipped.
- Refund issued.
- Custom-request received.
- Custom quote, with a secure payment link.
- Staff alerts to `ADMIN_NOTIFICATION_EMAILS`: new order, low stock and custom request. These also appear under **Admin → Notifications**.

## 10. Shipping, tax & duties

Configure shipping in **Admin → Shipping**:

- **Zones:** each zone is a list of ISO country codes. `*` means rest of world. The first active zone that lists the customer's country wins; otherwise the `*` zone applies. Each zone sets:
  - Tax rate, either inclusive or exclusive.
  - Duties policy: buyer pays on delivery (DAP), included (DDP), or not applicable.
  - A duties note shown at checkout.
- **Methods:** each zone has methods (for example Standard or Express) with:
  - Carrier.
  - Minimum and maximum transit days.
  - An optional free-shipping threshold.
- **Rates:** each method has rates:
  - Flat or weight-based.
  - Charge per additional item.
  - Maximum weight.
  - An optional override per **shipping profile**, so oversized rugs can cost more.

Delivery estimates are always shown as a **range**: production or handling time plus the method's transit days, in business days.

Customers must acknowledge at checkout that import duties and taxes may be charged by their country. Prices are never shown as duty-inclusive unless a zone is explicitly set to DDP. Only do that if your carrier actually supports it.

Live carrier-rate APIs (DHL, FedEx and others) are not wired in. Rates come from the tables above. To add one, replace `quoteShipping` in `src/lib/shipping.ts`, keeping its `ShippingOption` output.

To ship an order:

1. Open the order in **Admin → Orders**.
2. Add a shipment with the carrier and tracking number. The tracking URL is generated automatically for known carriers.
3. Optionally mark it shipped. The customer receives an email.

## 11. Local development

```bash
npm install
cp .env.example .env       # fill DATABASE_URL, BETTER_AUTH_SECRET, CRON_SECRET, ADMIN_*
npm run db:migrate         # apply migrations
npm run db:seed            # settings, zones, content, sample products, admin
npm run dev                # http://localhost:3000  (admin: /admin)
```

Useful scripts:

| Script | Purpose |
|---|---|
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Unit + integration tests (section 14) |
| `npm run build` | Production build |
| `npm run placeholders` | Regenerate the abstract SVG placeholder art |

To try payments locally, use Razorpay or Stripe **test keys**. Expose your dev server for webhooks with `stripe listen` or a tunnel such as ngrok, and point the Razorpay webhook at the tunnel URL.

## 12. Production deployment (Vercel)

1. Push the repository to GitHub and import it into Vercel.
2. Add all production environment variables (section 2). Set `NEXT_PUBLIC_SITE_URL` and `BETTER_AUTH_URL` to your real domain.
3. Set the **Build Command** to:
   ```
   prisma migrate deploy && next build
   ```
   This applies pending migrations on each deploy. Alternatively, run `npm run db:deploy` yourself from CI.
4. Deploy. Then, once, against the production database:
   ```bash
   SEED_SAMPLE_DATA=false npm run db:seed
   npm run admin:create -- --email you@yourdomain.com
   ```
5. Configure the payment webhooks for the production domain (section 7).
6. **Cron:** `vercel.json` schedules `/api/cron/expire-orders` daily. Vercel sends `Authorization: Bearer $CRON_SECRET`.
   - Stale checkout reservations are also released at the start of every checkout and when the admin dashboard loads, so stock is never locked for long.
   - On Vercel Pro you can change the schedule to `*/15 * * * *` for faster clean-up.
   - On Hobby, which allows daily crons only, you can also call the endpoint from an external scheduler with the same header.
7. Add your domain in Vercel. HTTPS and HSTS are on by default.

### Deploying on Netlify instead

Netlify detects Next.js and runs every server part of the app as Netlify Functions: pages, server actions, API routes and payment webhooks. `netlify.toml` sets the build to apply database migrations and then build the site.

1. Create a hosted PostgreSQL database, for example on [Neon](https://neon.tech). Copy two connection strings:
   - The **pooled** one, for `DATABASE_URL`.
   - The **direct** (non-pooled) one, for `DIRECT_DATABASE_URL`. It is used only for migrations.
2. Push the project to GitHub. In Netlify, choose **Add new site → Import an existing project** and pick the repository. The build settings come from `netlify.toml`.
3. Before the first deploy, add the environment variables from section 2 in **Site configuration → Environment variables**, plus `DIRECT_DATABASE_URL`. Set `NEXT_PUBLIC_SITE_URL` and `BETTER_AUTH_URL` to the Netlify address, for example `https://your-site.netlify.app`. If you change them later, redeploy.
4. Once, from your computer, with the production `DATABASE_URL` in your shell:
   ```bash
   SEED_SAMPLE_DATA=false npm run db:seed
   npm run admin:create -- --email you@yourdomain.com
   ```
5. **Order expiry:** `netlify/functions/expire-orders.mts` is a Netlify Scheduled Function that runs every 15 minutes. It needs `CRON_SECRET` to be set. `vercel.json` is ignored on Netlify.
6. Point the Razorpay and Stripe webhooks at `https://your-site.netlify.app/api/webhooks/...` (section 7).

## 13. How the important rules are enforced

| Rule | Where |
|---|---|
| **Client prices are never trusted.** Totals, discounts, shipping and tax are recomputed from the database inside the order transaction. A stale total shown to the customer is rejected. | `src/lib/checkout.ts` (`createOrder`), `src/lib/cart.ts` (`buildQuote`), `src/lib/pricing/engine.ts` |
| **Prices and currency are stored at purchase time.** Each order stores the charged currency, the exchange rate, and every amount in both charged and base currency. Later rate changes never alter it. | `Order` model, `convertQuoteAmounts` |
| **Duplicate orders are prevented.** Each checkout has a unique idempotency key, so a repeat submit returns the existing order. | `Order.idempotencyKey` |
| **Payments are processed once.** `confirmPayment` locks the payment row (`SELECT … FOR UPDATE`), verifies amount and currency, and is safe to call concurrently from the browser callback and webhooks. Webhook events are de-duplicated. | `src/lib/orders.ts`, `WebhookEvent` |
| **Stock can't be oversold.** Stock is reserved with an atomic conditional `UPDATE` at checkout, committed on payment, and released on expiry or cancellation. Returns can restock. Every change is logged in inventory history. | `src/lib/inventory.ts` |
| **Coupon limits hold under concurrency.** The global limit uses an atomic increment; per-customer limits are tracked by user and email. | `createOrder`, `src/lib/pricing/coupons.ts` |
| **Discount stacking is fixed.** Each line gets at most one automatic discount (the best one). Buy-X-get-Y applies only to lines without another discount. There is one coupon per order, and it skips discounted lines unless set to combine. Free-shipping coupons zero the shipping charge. | `src/lib/pricing/engine.ts` (header comment) |
| **Customers see only their own data.** Order pages require the owner, staff, or the order's secret access token. | `src/lib/order-access.ts` |
| **Admin permissions are checked server-side.** Every admin page and server action re-reads the user's role from the database. Refunds, settings and staff management are admin-only. Every change is written to the audit log. | `src/lib/session.ts`, `src/app/actions/admin/_guard.ts`, **Admin → Activity log** |
| **Reviews are genuine.** Only buyers with a paid order can review, once per purchased item. Reviews are moderated before they appear. | `src/app/actions/reviews.ts` |
| **Countdowns are real.** A countdown is shown only for a sale campaign with a real end time. | campaign settings |
| **Analytics are real.** Every figure is computed from paid orders in the database. There are no hard-coded numbers. | `src/lib/analytics.ts` |
| **Security hardening** | Rate limits on auth, checkout, contact, newsletter and uploads. Same-origin checks on the upload API. Security headers set in `next.config.ts`. CSV exports are protected against spreadsheet formula injection. |

## 14. Testing

```bash
npm test
```

**Unit tests** (`tests/unit`) cover:

- Money arithmetic.
- The pricing engine: stacking, caps, buy-X-get-Y, coupons, free shipping, inclusive and exclusive tax.
- Coupon rules.
- Shipping zones and rates.
- Order-status transitions.
- Razorpay signature verification.
- Admin form parsing.
- Etsy CSV import.

**Integration tests** (`tests/integration`) run against the database in `DATABASE_URL`. They cover:

- Server-side order creation with stock reservation.
- Idempotent checkout.
- Oversell protection.
- Total-mismatch rejection.
- Amount-mismatch rejection on payment.
- Concurrent duplicate payment confirmation, where exactly one wins.
- Order expiry releasing stock and coupon usage.
- Exchange-rate snapshots.

The integration tests create and then delete their own data. In CI, point `DATABASE_URL` at a **disposable** database after running `prisma migrate deploy`.

## 15. Project structure

```
prisma/                 schema, migrations, seed (+ seed-content)
scripts/                create-admin, placeholder generator
src/app/(store)/        storefront, account, checkout, CMS pages
src/app/admin/          admin dashboard (role-protected layout)
src/app/actions/        server actions (storefront + admin/*)
src/app/api/            auth, payment webhooks, uploads, cron, CSV export
src/components/         store/, admin/, shared/, ui/ (shadcn)
src/lib/                domain logic: pricing, cart, checkout, orders, inventory,
                        shipping, currency, analytics, payments, email, auth
src/proxy.ts            request proxy (Next 16 "middleware")
tests/                  unit + integration tests (Vitest)
```

## 16. Launch checklist

- [ ] Replace or delete the sample products. Import real listings from Etsy or add them with real photos.
- [ ] Review the policy pages (shipping, returns, privacy, terms) in **Admin → Content → Pages**. They are templates.
- [ ] Set real shipping rates, transit times, tax rates and duties notes for each zone.
- [ ] Check the currency rates. Enable only currencies your payment provider supports.
- [ ] Complete a live test payment and a refund with each enabled provider, and confirm the webhooks arrive.
- [ ] Send a test of each email from your verified domain.
- [ ] Set `ADMIN_NOTIFICATION_EMAILS`, `CRON_SECRET` and Upstash.
- [ ] Remove the demo coupons and campaign, and remove `ADMIN_PASSWORD` from the environment.
