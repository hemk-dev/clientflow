# ClientFlow

Client and project management for freelancers and agencies. Every organization gets its own workspace, and every client gets a portal where they follow projects, approve work and pay invoices.

Next.js (App Router, Server Actions, Route Handlers), TypeScript, Tailwind, shadcn/ui, PostgreSQL with Prisma, Auth.js, Stripe, S3, Pusher, Inngest, Resend.

## Run it locally

You need Node 22.12 or newer and a PostgreSQL database (Neon works, also for development).

```bash
npm install
cp .env.example .env     # then fill in the four required values
npm run db:deploy        # creates the tables
npm run db:seed          # creates the plans and your platform admin
npm run dev              # http://localhost:3000
```

Required in `.env`:

| Variable | Where it comes from |
|---|---|
| `DATABASE_URL` | Neon > Connect > **pooled** connection string (host contains `-pooler`) |
| `DIRECT_URL` | The same screen with pooling switched off. Only migrations use it |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000`, later your domain |

Set `SUPER_ADMIN_EMAIL` before seeding. The seed prints a password once if you did not choose one.

**To look around with sample data**, run `npm run db:seed:demo`. Sign in with the password `clientflow-demo` as `owner@demo.test`, `manager@demo.test`, `designer@demo.test`, `developer@demo.test` or `client@demo.test` (the portal). Do not do this on a live database: the passwords are public.

**Without an email key**, messages are kept in the database. With `ENABLE_DEV_MAILBOX=true` you read them, including confirmation links, at `/dev/mailbox`.

## What each service adds

Everything works without these except the feature in the table. Nothing pretends to work: the screen says what is missing.

| Service | Variables | Without it |
|---|---|---|
| Resend | `RESEND_API_KEY`, `EMAIL_FROM` | No email leaves the app. **Needed in production**, because new accounts confirm their address by email |
| AWS S3 | `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Files go to `./.storage`. **Needed on Vercel**, which has no lasting disk |
| Stripe | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CONNECT_WEBHOOK_SECRET` | No paid plans or online invoice payment. Payments can be recorded by hand |
| Inngest | `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | No automatic invoice reminders, overdue marking or deadline alerts |
| Pusher | `PUSHER_APP_ID`, `PUSHER_SECRET`, `NEXT_PUBLIC_PUSHER_KEY`, `NEXT_PUBLIC_PUSHER_CLUSTER` | Notifications refresh every 30 seconds, and pages when opened |
| Google | `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | The Google button is hidden |

## Deploy to Vercel

1. Push the project to a Git repository and import it in Vercel. Keep the default build settings.
2. Add the variables above under Settings > Environment Variables. Set `NEXT_PUBLIC_APP_URL` to the final address. Leave `ENABLE_DEV_MAILBOX` out. `NEXT_PUBLIC_*` values and `S3_BUCKET`, `S3_REGION` and `S3_ENDPOINT` are read during the build, so redeploy after changing them.
3. Create the tables once, and again after every schema change, from your machine: put the production `DIRECT_URL` in `.env`, then run `npm run db:deploy` and `npm run db:seed`.
4. Connect the services:
   - **Google**: authorized redirect URI `https://YOUR-DOMAIN/api/auth/callback/google`.
   - **Resend**: verify your sending domain and use it in `EMAIL_FROM`.
   - **Stripe**: enable Connect (standard accounts). Create **two** webhook endpoints, both at `https://YOUR-DOMAIN/api/stripe/webhook`:
     - *Your account*: `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.finalized`, `invoice.payment_failed`. Secret: `STRIPE_WEBHOOK_SECRET`.
     - *Connected accounts*: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`, `account.updated`. Secret: `STRIPE_CONNECT_WEBHOOK_SECRET`.
     - Products and prices are created from Platform admin > Plans, or on the first purchase. Also switch on the customer portal in Stripe.
   - **Inngest**: install its Vercel integration, or sync `https://YOUR-DOMAIN/api/inngest`.
   - **Pusher**: create a Channels app. Private channels are authorized by `/api/realtime/auth`.
   - **S3**: keep "Block all public access" on. Give the key `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` on the bucket's objects and `s3:ListBucket` on the bucket, and add this CORS rule:

```json
[{ "AllowedOrigins": ["https://YOUR-DOMAIN"], "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3000 }]
```

5. Open `/api/health`. It answers 200 when the app can reach the database.

## Before you charge people

- Plan names, prices and limits are starting values. Change them in Platform admin > Plans.
- There are no terms of service or privacy policy pages. Add your own.

## How it is put together

```
prisma/               schema, migrations, seed, demo data
src/app/              pages and route handlers: (site), (auth), app/[org], portal/[org], admin, account, api
src/components/       ui (shadcn), app, forms, charts, marketing
src/lib/              pure rules shared by browser and server: validation, permissions, invoice math
src/server/actions/   server actions: thin, one line each
src/server/services/  business logic, one file per module. No React, no request objects
src/server/jobs/      Inngest functions and the daily jobs they run
```

**A change travels one way**: form > server action > `orgAction` (signed in, member, organization active, permission, Zod) > service > database. Add a feature by writing a schema, a service and one action line.

**Tenants are kept apart twice.** Services use `ctx.db`, a Prisma client that adds `organizationId` to every query and refuses to write another organization's rows (`src/server/tenant-db.ts`). Underneath, the main relations use composite foreign keys on `(organizationId, id)`, so the database itself rejects a task in one organization that points at a project in another.

**Roles** are Owner, Admin, Manager, Member and Client (`src/lib/permissions.ts`). Each person can be given or refused single permissions on top. Members see only projects they are assigned to. Clients only ever reach the portal.

**Money** is stored in whole cents. Payments go through one function that locks the invoice first, for manual entries and Stripe alike. Every Stripe event is processed once.

## Checks

```bash
npm run typecheck && npm run lint
npm test                  # rules, and services against a real Postgres
npm run build && npm run test:e2e   # the full journey in a browser
```

Tests use a separate database: the one in `DATABASE_URL` with `_test` added to its name, or `TEST_DATABASE_URL`. Create it first, because tests **empty** it. Install the browser once with `npx playwright install chromium`.

## Credits

Hanken Grotesk, Bricolage Grotesque and Noto Sans (SIL Open Font License). Icons by Lucide (ISC). No stock photos are used; the product pictures on the landing page are drawn in HTML.
