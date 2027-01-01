import Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/server/db";
import { POST } from "@/app/api/stripe/webhook/route";
import { createClient } from "@/server/services/clients";
import { createInvoice, recordPayment, sendInvoice, updateInvoice, voidInvoice } from "@/server/services/invoices";
import { inviteMember } from "@/server/services/organizations";
import { syncSubscription } from "@/server/services/stripe-billing";
import { markOverdue, reminderDue, sendInvoiceReminders } from "@/server/jobs/tasks";
import { renderInvoicePdf } from "@/server/pdf/invoice";
import { getInvoice } from "@/server/services/invoices";
import { addDays, todayUtc } from "@/lib/format";
import { agency, code, reset, type Agency } from "./world";

vi.mock("next/server", async (load) => ({ ...(await load<typeof import("next/server")>()), after: () => { throw new Error("no request"); } }));
let a: Agency;
beforeEach(async () => { await reset(); a = await agency("alpha"); });
const values = (over = {}) => ({ clientId: a.client.id, projectId: null, issueDate: todayUtc(), dueDate: addDays(todayUtc(), 14), notes: null, discountType: "PERCENT" as const, discountValue: 1000, tax: 2000, items: [{ name: "Design", description: null, quantity: 250, unitPrice: 10_000 }], ...over });
const sent = async (over = {}) => { const { id } = await createInvoice(a.owner, values(over)); await sendInvoice(a.owner, { id }); return id; };
const pay = (invoiceId: string, amount: number) => recordPayment(a.owner, { invoiceId, amount, method: "BANK_TRANSFER", reference: null, paidAt: todayUtc() });
const row = (id: string) => prisma.invoice.findUniqueOrThrow({ where: { id } });
const event = (type: string, object: unknown, o: { account?: string; id?: string; secret?: string } = {}) => {
  const body = JSON.stringify({ id: o.id ?? `evt_${Math.random()}`, object: "event", type, created: Math.floor(Date.now() / 1000), ...(o.account ? { account: o.account } : {}), data: { object } });
  const signature = Stripe.webhooks.generateTestHeaderString({ payload: body, secret: o.secret ?? (o.account ? "whsec_connect" : "whsec_platform") });
  return POST(new Request("http://localhost/api/stripe/webhook", { method: "POST", body, headers: { "stripe-signature": signature } }));
};
const paidSession = (invoiceId: string, amount_total: number, organizationId = a.org.id) => ({ payment_status: "paid", amount_total, payment_intent: "pi_1", metadata: { kind: "invoice", organizationId, invoiceId } });

describe("invoices", () => {
  it("works out totals on the server and gives every invoice its own number", async () => {
    const ids = await Promise.all(Array.from({ length: 6 }, () => createInvoice(a.owner, values())));
    const rows = await Promise.all(ids.map((i) => row(i.id)));
    expect(new Set(rows.map((r) => r.number)).size).toBe(6);
    expect(rows[0]).toMatchObject({ subtotalCents: 25_000, discountCents: 2_500, taxCents: 4_500, totalCents: 27_000, status: "DRAFT" });
  });
  it("takes part payments, refuses too much, and marks it paid at the end", async () => {
    const { id: draft } = await createInvoice(a.owner, values()); await expect(pay(draft, 100)).rejects.toMatchObject(code("CONFLICT"));
    const id = await sent(); await pay(id, 7_000); expect(await row(id)).toMatchObject({ status: "SENT", paidCents: 7_000 });
    await expect(pay(id, 20_001)).rejects.toMatchObject(code("INVALID"));
    await pay(id, 20_000); expect(await row(id)).toMatchObject({ status: "PAID", paidCents: 27_000 });
    await expect(updateInvoice(a.owner, { id, values: values() })).rejects.toMatchObject(code("CONFLICT")); await expect(voidInvoice(a.owner, { id })).rejects.toMatchObject(code("CONFLICT"));
  });
  it("does not lose money when two payments arrive together", async () => {
    const id = await sent(); const r = await Promise.allSettled([pay(id, 20_000), pay(id, 20_000)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1); expect((await row(id)).paidCents).toBe(20_000);
  });
  it("makes a real PDF", async () => {
    const pdf = Buffer.from(await renderInvoicePdf(a.org, await getInvoice(a.owner, await sent({ notes: "Zażółć ₹ €" })))); expect(pdf.subarray(0, 5).toString()).toBe("%PDF-"); expect(pdf.length).toBeGreaterThan(5_000);
  });
  it("marks late invoices and reminds the client once, not twice", async () => {
    const id = await sent(); await prisma.invoice.update({ where: { id }, data: { dueDate: addDays(todayUtc(), -1), sentAt: addDays(todayUtc(), -10) } });
    await markOverdue(); expect((await row(id)).status).toBe("OVERDUE");
    await prisma.emailLog.deleteMany(); expect(await sendInvoiceReminders()).toBe(1); expect(await sendInvoiceReminders()).toBe(0);
    expect((await prisma.emailLog.findMany()).map((m) => m.to)).toEqual([a.portal.user.email]);
  });
  it("reminds three days before, after the due date, then weekly, and stops", () => {
    const t = todayUtc(), i = { dueDate: addDays(t, 3), sentAt: addDays(t, -5), lastReminderAt: null, reminderCount: 0 };
    expect(reminderDue(i)).toBe("reminder"); expect(reminderDue({ ...i, dueDate: addDays(t, 2) })).toBeNull(); expect(reminderDue({ ...i, dueDate: addDays(t, -10), lastReminderAt: addDays(t, -3) })).toBeNull();
    expect(reminderDue({ ...i, dueDate: addDays(t, -10), lastReminderAt: addDays(t, -7) })).toBe("overdue"); expect(reminderDue({ ...i, reminderCount: 6 })).toBeNull();
  });
});

describe("Stripe webhook", () => {
  beforeEach(async () => { await prisma.organization.update({ where: { id: a.org.id }, data: { stripeAccountId: "acct_a", stripeChargesEnabled: true } }); });
  it("refuses a forged or missing signature", async () => {
    const id = await sent(); expect((await event("checkout.session.completed", paidSession(id, 27_000), { account: "acct_a", secret: "whsec_wrong" })).status).toBe(400);
    expect((await POST(new Request("http://localhost/x", { method: "POST", body: "{}" }))).status).toBe(400); expect((await row(id)).paidCents).toBe(0);
  });
  it("records a payment once, even when Stripe sends it again", async () => {
    const id = await sent(), o = { account: "acct_a", id: "evt_same" };
    expect((await event("checkout.session.completed", paidSession(id, 27_000), o)).status).toBe(200); await event("checkout.session.completed", paidSession(id, 27_000), o); await event("checkout.session.completed", paidSession(id, 27_000), { account: "acct_a" });
    expect(await row(id)).toMatchObject({ status: "PAID", paidCents: 27_000 }); expect(await prisma.payment.count()).toBe(1);
  });
  it("does not let one connected account pay another organization's invoice", async () => {
    const b = await agency("beta"); await prisma.organization.update({ where: { id: b.org.id }, data: { stripeAccountId: "acct_b" } }); const id = await sent();
    await event("checkout.session.completed", paidSession(id, 27_000), { account: "acct_b" }); await event("checkout.session.completed", paidSession(id, 27_000, b.org.id), { account: "acct_b", id: "evt_2" });
    expect((await row(id)).paidCents).toBe(0);
  });
  it("reopens the invoice after a refund", async () => {
    const id = await sent(); await event("checkout.session.completed", paidSession(id, 27_000), { account: "acct_a" });
    await event("charge.refunded", { payment_intent: "pi_1", amount_refunded: 10_000 }, { account: "acct_a" }); await event("charge.refunded", { payment_intent: "pi_1", amount_refunded: 10_000 }, { account: "acct_a" });
    expect(await row(id)).toMatchObject({ status: "SENT", paidCents: 17_000 });
  });
});

describe("plans", () => {
  const client = { name: "New", companyName: null, email: null, phone: null, website: null, address: null, industry: null, source: null, notes: null, status: "LEAD" as const, ownerId: null };
  it("stops at the plan's limits", async () => {
    const s = await agency("small", "free"); await createClient(s.owner, client);
    await expect(createClient(s.owner, client)).rejects.toMatchObject(code("LIMIT")); await expect(inviteMember(s.owner, { email: "x@small.test", role: "MEMBER" })).rejects.toMatchObject(code("LIMIT"));
  });
  it("falls back to the free limits when a trial runs out", async () => {
    const s = await agency("trial", "studio"); await createClient(s.owner, client); await createClient(s.owner, client);
    await prisma.subscription.update({ where: { organizationId: s.org.id }, data: { status: "TRIALING", trialEndsAt: addDays(todayUtc(), -1) } });
    await expect(createClient(s.owner, client)).rejects.toMatchObject(code("LIMIT"));
  });
  it("follows the subscription that Stripe reports", async () => {
    const plan = await prisma.plan.update({ where: { key: "studio" }, data: { stripeYearlyPriceId: "price_y" } });
    const sub = { id: "sub_1", customer: "cus_1", status: "active", metadata: { organizationId: a.org.id }, items: { data: [{ price: { id: "price_y", product: "prod_1", recurring: { interval: "year" } }, current_period_end: 1_830_000_000 }] }, trial_end: null, cancel_at_period_end: true, cancel_at: null, canceled_at: null };
    await syncSubscription(sub as unknown as Stripe.Subscription);
    expect(await prisma.subscription.findUniqueOrThrow({ where: { organizationId: a.org.id } })).toMatchObject({ planId: plan.id, status: "ACTIVE", interval: "YEAR", cancelAtPeriodEnd: true });
  });
});
