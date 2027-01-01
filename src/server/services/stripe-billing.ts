import "server-only";
import type Stripe from "stripe";
import type { BillingInterval, SubscriptionStatus } from "@/generated/prisma/enums";
import type { Plan } from "@/generated/prisma/client";
import { currentStatus, isOpen } from "@/lib/invoice-status";
import { record } from "../activity";
import type { OrgContext } from "../context";
import { prisma } from "../db";
import { appUrl, env, features } from "../env";
import { AppError, notFoundError } from "../errors";
import { log } from "../logger";
import { notify } from "../notify";
import { stripe } from "../stripe";
import { FREE_KEY, getUsage, limitsOf } from "./billing";
import { applyPayment, applyRefund, getInvoice } from "./invoices";
import { who } from "./organizations";

// ───────────── Client invoice payments (Stripe Connect: money goes to the organization's own account)

export async function connectStripe(ctx: OrgContext) {
  let account = ctx.org.stripeAccountId;
  if (!account) {
    const created = await stripe().accounts.create({ type: "standard", email: ctx.org.billingEmail ?? ctx.user.email, metadata: { organizationId: ctx.org.id } });
    account = created.id;
    await prisma.organization.update({ where: { id: ctx.org.id }, data: { stripeAccountId: account } });
    await record(ctx.db, who(ctx), { action: "stripe.connected", summary: "started connecting Stripe", entityType: "organization", entityId: ctx.org.id });
  }
  const back = appUrl(`/app/${ctx.org.slug}/settings?stripe=return`);
  const link = await stripe().accountLinks.create({ account, type: "account_onboarding", refresh_url: back, return_url: back });
  return { url: link.url };
}

export async function refreshStripeAccount(ctx: OrgContext) {
  if (!ctx.org.stripeAccountId || !features.stripe()) return ctx.org.stripeChargesEnabled;
  const a = await stripe().accounts.retrieve(ctx.org.stripeAccountId);
  if (a.charges_enabled !== ctx.org.stripeChargesEnabled) await prisma.organization.update({ where: { id: ctx.org.id }, data: { stripeChargesEnabled: a.charges_enabled } });
  return a.charges_enabled;
}

export const canPayOnline = (org: { stripeAccountId: string | null; stripeChargesEnabled: boolean }) => features.stripe() && !!org.stripeAccountId && org.stripeChargesEnabled;

/** Called by the client from the portal. */
export async function payInvoice(ctx: OrgContext, { id }: { id: string }) {
  const inv = await getInvoice(ctx, id);
  if (!isOpen(currentStatus(inv))) throw new AppError("CONFLICT", "This invoice is not open for payment.");
  if (!canPayOnline(ctx.org)) throw new AppError("NOT_CONFIGURED", `${ctx.org.name} does not accept online payments yet. Use the payment details on the invoice.`);
  const due = inv.totalCents - inv.paidCents;
  const page = appUrl(`/portal/${ctx.org.slug}/invoices/${inv.id}`);
  const metadata = { kind: "invoice", organizationId: ctx.org.id, invoiceId: inv.id };
  const session = await stripe().checkout.sessions.create({
    mode: "payment", customer_email: ctx.user.email, success_url: `${page}?paid=1`, cancel_url: page, metadata, payment_intent_data: { metadata },
    line_items: [{ quantity: 1, price_data: { currency: inv.currency.toLowerCase(), unit_amount: due, product_data: { name: `Invoice ${inv.number}` } } }],
    // The amount is fixed when the page opens, so an old page must not stay payable for long.
    expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
  }, { stripeAccount: ctx.org.stripeAccountId! });
  return { url: session.url! };
}

// ───────────── ClientFlow subscriptions (money goes to the platform)

const priceOf = (p: Plan, i: BillingInterval) => (i === "YEAR" ? p.stripeYearlyPriceId : p.stripeMonthlyPriceId);
const billingPage = (ctx: OrgContext) => appUrl(`/app/${ctx.org.slug}/settings/billing`);

async function customerFor(ctx: OrgContext) {
  const sub = await prisma.subscription.findUnique({ where: { organizationId: ctx.org.id } });
  if (sub?.stripeCustomerId) return sub.stripeCustomerId;
  const c = await stripe().customers.create({ name: ctx.org.name, email: ctx.org.billingEmail ?? ctx.user.email, metadata: { organizationId: ctx.org.id } }, { idempotencyKey: `customer-${ctx.org.id}` });
  await prisma.subscription.update({ where: { organizationId: ctx.org.id }, data: { stripeCustomerId: c.id } });
  return c.id;
}

/** A downgrade is refused while usage is above the new limits, instead of hiding people's data. */
async function assertFits(ctx: OrgContext, plan: Plan) {
  const usage = await getUsage(ctx), max = limitsOf(plan);
  const over = (["members", "clients", "projects", "storage"] as const).filter((k) => max[k] !== null && usage[k] > max[k]!);
  if (over.length) throw new AppError("LIMIT", `You use more ${over.join(", ")} than the ${plan.name} plan allows. Reduce those first.`);
}

/** New subscribers go to Checkout. Existing ones switch in place, and Stripe prorates the difference. */
export async function changePlan(ctx: OrgContext, { planKey, interval }: { planKey: string; interval: BillingInterval }) {
  const plan = await prisma.plan.findUnique({ where: { key: planKey } });
  if (!plan || !plan.isPublic) throw notFoundError("That plan");
  const sub = await prisma.subscription.findUnique({ where: { organizationId: ctx.org.id } });
  const live = !!sub?.stripeSubscriptionId && (sub.status === "ACTIVE" || sub.status === "PAST_DUE" || sub.status === "TRIALING");
  await assertFits(ctx, plan);
  if (plan.key === FREE_KEY) {
    if (live) return setCancel(ctx, { cancel: true });
    await prisma.subscription.upsert({ where: { organizationId: ctx.org.id }, create: { organizationId: ctx.org.id, planId: plan.id, status: "ACTIVE" }, update: { planId: plan.id, status: "ACTIVE", trialEndsAt: null } });
    await record(ctx.db, who(ctx), { action: "subscription.changed", summary: `switched to the ${plan.name} plan`, entityType: "subscription" });
    return { url: null };
  }
  if (!features.stripe()) throw new AppError("NOT_CONFIGURED", "Paid plans are not available yet. The platform owner still has to add Stripe keys.");
  const price = priceOf(plan, interval) ?? (await syncPlanToStripe(plan).then((p) => priceOf(p, interval)));
  if (!price) throw new AppError("NOT_CONFIGURED", "That plan has no price in Stripe yet.");
  if (live) {
    const current = await stripe().subscriptions.retrieve(sub.stripeSubscriptionId!);
    const updated = await stripe().subscriptions.update(current.id, { items: [{ id: current.items.data[0].id, price }], proration_behavior: "create_prorations", cancel_at_period_end: false, metadata: { organizationId: ctx.org.id } });
    await syncSubscription(updated);
    await record(ctx.db, who(ctx), { action: "subscription.changed", summary: `switched to the ${plan.name} plan`, entityType: "subscription" });
    return { url: null };
  }
  const trialEnd = sub?.status === "TRIALING" && sub.trialEndsAt ? Math.floor(sub.trialEndsAt.getTime() / 1000) : 0;
  const metadata = { kind: "subscription", organizationId: ctx.org.id };
  const session = await stripe().checkout.sessions.create({
    mode: "subscription", customer: await customerFor(ctx), line_items: [{ price, quantity: 1 }], metadata, allow_promotion_codes: true,
    // Trial days already promised are kept. Stripe needs at least 48 hours.
    subscription_data: { metadata, ...(trialEnd > Date.now() / 1000 + 49 * 3600 ? { trial_end: trialEnd } : {}) },
    success_url: `${billingPage(ctx)}?done=1`, cancel_url: billingPage(ctx),
  });
  return { url: session.url };
}

export async function setCancel(ctx: OrgContext, { cancel }: { cancel: boolean }) {
  const sub = await prisma.subscription.findUnique({ where: { organizationId: ctx.org.id } });
  if (!sub?.stripeSubscriptionId) throw new AppError("CONFLICT", "There is no paid subscription to change.");
  await syncSubscription(await stripe().subscriptions.update(sub.stripeSubscriptionId, { cancel_at_period_end: cancel }));
  await record(ctx.db, who(ctx), { action: cancel ? "subscription.canceled" : "subscription.resumed", summary: cancel ? "canceled the subscription at the end of the period" : "resumed the subscription", entityType: "subscription" });
  return { url: null };
}

/** Stripe's own page for cards and receipts. */
export async function billingPortal(ctx: OrgContext) {
  const s = await stripe().billingPortal.sessions.create({ customer: await customerFor(ctx), return_url: billingPage(ctx) });
  return { url: s.url };
}

/** Prices in Stripe cannot be edited, so a changed amount gets a new price. Current subscribers keep theirs. */
export async function syncPlanToStripe(plan: Plan, changed = { monthly: false, yearly: false }): Promise<Plan> {
  if (!features.stripe() || plan.key === FREE_KEY) return plan;
  const product = plan.stripeProductId ?? (await stripe().products.create({ name: `ClientFlow ${plan.name}`, metadata: { planKey: plan.key } })).id;
  const make = (unit_amount: number, interval: "month" | "year") => stripe().prices.create({ product, currency: plan.currency.toLowerCase(), unit_amount, recurring: { interval }, metadata: { planKey: plan.key } }).then((p) => p.id);
  const stripeMonthlyPriceId = plan.monthlyCents > 0 ? (!changed.monthly && plan.stripeMonthlyPriceId) || (await make(plan.monthlyCents, "month")) : null;
  const stripeYearlyPriceId = plan.yearlyCents > 0 ? (!changed.yearly && plan.stripeYearlyPriceId) || (await make(plan.yearlyCents, "year")) : null;
  return prisma.plan.update({ where: { id: plan.id }, data: { stripeProductId: product, stripeMonthlyPriceId, stripeYearlyPriceId } });
}

const STATUS: Partial<Record<Stripe.Subscription.Status, SubscriptionStatus>> = { trialing: "TRIALING", active: "ACTIVE", past_due: "PAST_DUE", unpaid: "PAST_DUE", canceled: "CANCELED", incomplete: "INCOMPLETE", incomplete_expired: "CANCELED", paused: "CANCELED" };
const at = (s?: number | null) => (s ? new Date(s * 1000) : null);

export async function syncSubscription(s: Stripe.Subscription) {
  const customer = typeof s.customer === "string" ? s.customer : s.customer.id;
  const row = await prisma.subscription.findFirst({ where: { OR: [{ stripeSubscriptionId: s.id }, { stripeCustomerId: customer }, ...(s.metadata?.organizationId ? [{ organizationId: s.metadata.organizationId }] : [])] } });
  if (!row) { log.warn("subscription for unknown customer", { subscription: s.id }); return; }
  const status = STATUS[s.status] ?? "INCOMPLETE";
  // A late event about a replaced subscription must not overwrite the current one.
  if (row.stripeSubscriptionId && row.stripeSubscriptionId !== s.id && status === "CANCELED") return;
  // An abandoned first payment must not cut a running trial short.
  if (status === "INCOMPLETE" && !row.stripeSubscriptionId) return;
  const item = s.items.data[0], price = item?.price;
  const plan = price ? await prisma.plan.findFirst({ where: { OR: [{ stripeMonthlyPriceId: price.id }, { stripeYearlyPriceId: price.id }, { stripeProductId: typeof price.product === "string" ? price.product : price.product.id }] } }) : null;
  await prisma.subscription.update({
    where: { id: row.id },
    data: {
      stripeSubscriptionId: s.id, stripeCustomerId: customer, status, ...(plan ? { planId: plan.id } : {}), interval: price?.recurring?.interval === "year" ? "YEAR" : "MONTH",
      trialEndsAt: at(s.trial_end), currentPeriodEnd: at(item?.current_period_end), cancelAtPeriodEnd: s.cancel_at_period_end || !!s.cancel_at, canceledAt: at(s.canceled_at),
    },
  });
}

async function saveSubscriptionInvoice(i: Stripe.Invoice) {
  const customer = typeof i.customer === "string" ? i.customer : i.customer?.id;
  const sub = customer ? await prisma.subscription.findUnique({ where: { stripeCustomerId: customer }, include: { organization: { include: { members: { where: { role: "OWNER" } } } } } }) : null;
  if (!sub || !i.id) return null;
  const data = { number: i.number, amountCents: i.status === "paid" ? i.amount_paid : i.amount_due, currency: i.currency.toUpperCase(), status: i.status ?? "open", hostedUrl: i.hosted_invoice_url ?? null, pdfUrl: i.invoice_pdf ?? null, periodStart: at(i.period_start), periodEnd: at(i.period_end) };
  await prisma.subscriptionInvoice.upsert({ where: { stripeInvoiceId: i.id }, create: { ...data, organizationId: sub.organizationId, stripeInvoiceId: i.id, createdAt: at(i.created)! }, update: data });
  return sub;
}

// ───────────── Webhook

export function verifyEvent(body: string, signature: string): Stripe.Event {
  const secrets = [env().STRIPE_WEBHOOK_SECRET, env().STRIPE_CONNECT_WEBHOOK_SECRET].filter((s): s is string => !!s);
  if (!secrets.length) throw new AppError("NOT_CONFIGURED", "No webhook secret is configured.");
  for (const secret of secrets) { try { return stripe().webhooks.constructEvent(body, signature, secret); } catch { /* try the other endpoint's secret */ } }
  throw new AppError("INVALID", "The signature does not match.");
}

/** Each event is handled once. If handling fails the marker is removed, so Stripe's retry gets another go. */
export async function handleEvent(event: Stripe.Event) {
  const { count } = await prisma.stripeEvent.createMany({ data: [{ id: event.id, type: event.type }], skipDuplicates: true });
  if (!count) return "duplicate";
  try { await route(event); return "handled"; } catch (e) {
    await prisma.stripeEvent.deleteMany({ where: { id: event.id } });
    throw e;
  }
}

async function route(event: Stripe.Event) {
  // Events from connected accounts carry `account`. They may only touch the organization that owns that account.
  if (event.account) {
    const org = await prisma.organization.findUnique({ where: { stripeAccountId: event.account } });
    if (!org) return;
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const s = event.data.object;
        if (s.payment_status !== "paid" || s.metadata?.kind !== "invoice" || s.metadata.organizationId !== org.id || !s.metadata.invoiceId) return;
        const intent = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id;
        if (!intent || !s.amount_total) return;
        await applyPayment(org.id, s.metadata.invoiceId, { amountCents: s.amount_total, method: "STRIPE", paidAt: new Date(event.created * 1000), reference: intent, stripePaymentIntentId: intent }, null);
        return;
      }
      case "charge.refunded": {
        const c = event.data.object, intent = typeof c.payment_intent === "string" ? c.payment_intent : c.payment_intent?.id;
        if (intent) await applyRefund(org.id, intent, c.amount_refunded);
        return;
      }
      case "account.updated":
        await prisma.organization.update({ where: { id: org.id }, data: { stripeChargesEnabled: event.data.object.charges_enabled } });
        return;
    }
    return;
  }
  switch (event.type) {
    case "customer.subscription.created": case "customer.subscription.updated": case "customer.subscription.deleted":
      // Events can arrive out of order, so the current state is fetched rather than trusted from the payload.
      await syncSubscription(event.type === "customer.subscription.deleted" ? event.data.object : await stripe().subscriptions.retrieve(event.data.object.id));
      return;
    case "invoice.paid": case "invoice.finalized": case "invoice.payment_failed": {
      const sub = await saveSubscriptionInvoice(event.data.object);
      if (sub && event.type === "invoice.payment_failed") {
        await notify({ organizationId: sub.organizationId, userIds: sub.organization.members.map((m) => m.userId), type: "INVOICE", title: "Your ClientFlow payment failed", body: "Update your card to keep your plan.", href: `/app/${sub.organization.slug}/settings/billing`, dedupe: `payfail:${event.id}` });
      }
      return;
    }
  }
}
