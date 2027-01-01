import "server-only";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { addDays, money, todayUtc } from "@/lib/format";
import { invoiceTotals, lineAmount } from "@/lib/invoice-math";
import { INVOICE_STATUS } from "@/lib/labels";
import { resolvePermissions } from "@/lib/permissions";
import { listParams, oneOf, type invoiceSchema, type paymentSchema } from "@/lib/validation";
import { record } from "../activity";
import type { OrgContext } from "../context";
import { prisma } from "../db";
import { mail } from "../email/templates";
import { sendMail } from "../email";
import { appUrl } from "../env";
import { AppError, notFoundError } from "../errors";
import { dispatchMail } from "../jobs/dispatch";
import { notify } from "../notify";
import { portalUserIds } from "./access";
import { issueInvitation, who } from "./organizations";

const PAGE_SIZE = 20;
const SORTS = ["issueDate", "dueDate", "number", "totalCents"] as const;

/** OVERDUE also covers sent invoices whose date has passed but the daily job has not seen yet. */
export function statusWhere(status?: keyof typeof INVOICE_STATUS): Prisma.InvoiceWhereInput {
  const today = todayUtc();
  if (status === "OVERDUE") return { OR: [{ status: "OVERDUE" }, { status: "SENT", dueDate: { lt: today } }] };
  if (status === "SENT") return { status: "SENT", dueDate: { gte: today } };
  return status ? { status } : {};
}

/** Portal users see their own client's invoices, and never a draft. */
function invoiceScope(ctx: OrgContext): Prisma.InvoiceWhereInput {
  if (ctx.isClient) return { clientId: ctx.member.clientId ?? "none", status: { not: "DRAFT" } };
  return ctx.can("invoices:read") ? {} : { id: "none" };
}

export async function listInvoices(ctx: OrgContext, sp: Record<string, string | string[] | undefined>) {
  const p = listParams(sp, SORTS, "issueDate");
  const where: Prisma.InvoiceWhereInput = {
    AND: [invoiceScope(ctx), statusWhere(oneOf(p.get("status"), INVOICE_STATUS)), {
      clientId: p.get("client"), projectId: p.get("project"),
      ...(p.q ? { OR: [{ number: { contains: p.q, mode: "insensitive" } }, { client: { name: { contains: p.q, mode: "insensitive" } } }, { client: { companyName: { contains: p.q, mode: "insensitive" } } }] } : {}),
    }],
  };
  const [rows, total] = await Promise.all([
    ctx.db.invoice.findMany({ where, orderBy: [{ [p.sort]: p.dir }, { id: "desc" }], take: PAGE_SIZE, skip: (p.page - 1) * PAGE_SIZE, include: { client: { select: { name: true, companyName: true } }, project: { select: { name: true } } } }),
    ctx.db.invoice.count({ where }),
  ]);
  return { rows, total, page: p.page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), sort: p.sort, dir: p.dir };
}

export async function getInvoice(ctx: OrgContext, id: string) {
  const inv = await ctx.db.invoice.findFirst({
    where: { AND: [{ id }, invoiceScope(ctx)] },
    include: { client: true, project: { select: { id: true, name: true } }, items: { orderBy: { position: "asc" } }, payments: { orderBy: { paidAt: "desc" } } },
  });
  if (!inv) throw notFoundError("That invoice");
  return { ...inv, items: inv.items.map((i) => ({ ...i, quantity: Number(i.quantity) })) };
}
export type FullInvoice = Awaited<ReturnType<typeof getInvoice>>;

async function prepare(ctx: OrgContext, input: z.output<typeof invoiceSchema>) {
  const client = await ctx.db.client.findFirst({ where: { id: input.clientId } });
  if (!client) throw new AppError("INVALID", "Choose a client.", { clientId: "Choose a client" });
  if (input.projectId && !(await ctx.db.project.findFirst({ where: { id: input.projectId, clientId: client.id } }))) throw new AppError("INVALID", "That project belongs to another client.", { projectId: "Choose one of this client's projects" });
  const { items, tax, ...data } = input;
  // Totals are always worked out here. Figures sent by the browser are ignored.
  const lines = items.map((i, position) => ({ name: i.name, description: i.description, quantity: i.quantity / 100, unitPriceCents: i.unitPrice, position }));
  return { data: { ...data, taxBps: tax, ...invoiceTotals(lines, { ...data, taxBps: tax }) }, lines: lines.map((l) => ({ ...l, amountCents: lineAmount(l) })) };
}

export async function createInvoice(ctx: OrgContext, input: z.output<typeof invoiceSchema>) {
  const { data, lines } = await prepare(ctx, input);
  const inv = await prisma.$transaction(async (tx) => {
    // The increment locks the row, so numbers never repeat or skip under load.
    const org = await tx.organization.update({ where: { id: ctx.org.id }, data: { nextInvoiceNumber: { increment: 1 } } });
    const number = `${org.invoicePrefix}-${String(org.nextInvoiceNumber - 1).padStart(4, "0")}`;
    const row = await tx.invoice.create({ data: { ...data, organizationId: org.id, number, currency: org.currency, items: { create: lines } } });
    await record(tx, who(ctx), { action: "invoice.created", summary: `drafted invoice ${number}`, entityType: "invoice", entityId: row.id, clientId: row.clientId, projectId: row.projectId });
    return row;
  });
  return { id: inv.id };
}

export async function updateInvoice(ctx: OrgContext, { id, values }: { id: string; values: z.output<typeof invoiceSchema> }) {
  const inv = await getInvoice(ctx, id);
  if (inv.status !== "DRAFT") throw new AppError("CONFLICT", "Only drafts can be edited. Void this invoice and create a new one.");
  const { data, lines } = await prepare(ctx, values);
  await ctx.db.invoice.update({ where: { id, status: "DRAFT" }, data: { ...data, items: { deleteMany: {}, create: lines } } });
  return { id };
}

/** Everyone at the client who should get invoice mail, with a link each of them can actually open. */
async function invoiceRecipients(ctx: OrgContext, inv: FullInvoice) {
  const users = await ctx.db.organizationMember.findMany({ where: { role: "CLIENT", clientId: inv.clientId }, include: { user: { select: { email: true } } } });
  if (users.length) return users.map((u) => ({ email: u.user.email, url: appUrl(`/portal/${ctx.org.slug}/invoices/${inv.id}`), secret: false }));
  if (!inv.client.email) throw new AppError("INVALID", "This client has no email address. Add one, or invite them to the portal, then send the invoice.");
  if (await ctx.db.organizationMember.findFirst({ where: { user: { email: inv.client.email } } })) throw new AppError("CONFLICT", "The client's email address belongs to someone on your team.");
  // No portal login yet: the invoice email doubles as the invitation.
  const { url } = await issueInvitation(ctx, { email: inv.client.email, role: "CLIENT", clientId: inv.clientId });
  return [{ email: inv.client.email, url, secret: true }];
}

export async function sendInvoice(ctx: OrgContext, { id }: { id: string }) {
  const inv = await getInvoice(ctx, id);
  if (inv.status === "VOID" || inv.status === "PAID") throw new AppError("CONFLICT", "This invoice is closed.");
  if (inv.totalCents <= 0) throw new AppError("INVALID", "An invoice needs a total above zero before it can be sent.");
  const to = await invoiceRecipients(ctx, inv);
  const first = inv.status === "DRAFT";
  if (first) {
    const { count } = await ctx.db.invoice.updateMany({ where: { id, status: "DRAFT" }, data: { status: "SENT", sentAt: new Date() } });
    if (!count) throw new AppError("CONFLICT", "This invoice was just sent.");
  }
  const kind = first ? "new" as const : inv.dueDate < todayUtc() ? "overdue" as const : "reminder" as const;
  for (const r of to) {
    const m = { to: r.email, ...mail.invoice({ org: ctx.org.name, number: inv.number, total: inv.totalCents - inv.paidCents, due: inv.dueDate, currency: inv.currency, url: r.url, kind }) };
    await (r.secret ? sendMail(m) : dispatchMail(m));
  }
  if (!first) await ctx.db.invoice.update({ where: { id }, data: { lastReminderAt: new Date(), reminderCount: { increment: 1 } } });
  await record(ctx.db, who(ctx), { action: first ? "invoice.sent" : "invoice.reminded", summary: first ? `sent invoice ${inv.number}` : `sent a reminder for invoice ${inv.number}`, entityType: "invoice", entityId: id, clientId: inv.clientId, projectId: inv.projectId, shared: true });
  return { first };
}

export async function voidInvoice(ctx: OrgContext, { id }: { id: string }) {
  const inv = await getInvoice(ctx, id);
  if (inv.paidCents > 0) throw new AppError("CONFLICT", "This invoice has payments, so it cannot be voided.");
  const { count } = await ctx.db.invoice.updateMany({ where: { id, status: { in: ["SENT", "OVERDUE"] }, paidCents: 0 }, data: { status: "VOID" } });
  if (!count) throw new AppError("CONFLICT", "Only sent, unpaid invoices can be voided.");
  await record(ctx.db, who(ctx), { action: "invoice.voided", summary: `voided invoice ${inv.number}`, entityType: "invoice", entityId: id, clientId: inv.clientId, projectId: inv.projectId, shared: true });
  return null;
}

export async function deleteInvoice(ctx: OrgContext, { id }: { id: string }) {
  const inv = await getInvoice(ctx, id);
  const { count } = await ctx.db.invoice.deleteMany({ where: { id, status: "DRAFT" } });
  if (!count) throw new AppError("CONFLICT", "Only drafts can be deleted.");
  await record(ctx.db, who(ctx), { action: "invoice.deleted", summary: `deleted the draft ${inv.number}`, entityType: "invoice", entityId: id, clientId: inv.clientId });
  return null;
}

type NewPayment = { amountCents: number; method: "STRIPE" | "BANK_TRANSFER" | "CARD" | "CASH" | "CHECK" | "OTHER"; paidAt: Date; reference?: string | null; stripePaymentIntentId?: string };

/** The single place money is applied to an invoice. Used by manual entry and by the Stripe webhook. */
export async function applyPayment(organizationId: string, invoiceId: string, p: NewPayment, actorId: string | null) {
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${invoiceId} AND "organizationId" = ${organizationId} FOR UPDATE`;
    const inv = await tx.invoice.findFirst({ where: { id: invoiceId, organizationId }, include: { organization: true } });
    if (!inv) throw notFoundError("That invoice");
    if (p.stripePaymentIntentId && (await tx.payment.findUnique({ where: { stripePaymentIntentId: p.stripePaymentIntentId } }))) return null;
    const online = p.method === "STRIPE";
    // Money Stripe already took must be recorded whatever state the invoice is in. Manual entries are checked.
    if (!online) {
      if (inv.status === "DRAFT" || inv.status === "VOID") throw new AppError("CONFLICT", "Payments can be added once the invoice has been sent.");
      const due = inv.totalCents - inv.paidCents;
      if (p.amountCents > due) throw new AppError("INVALID", `Only ${money(due, inv.currency)} is still due.`, { amount: `Up to ${money(due, inv.currency)}` });
    }
    await tx.payment.create({ data: { ...p, organizationId, invoiceId, currency: inv.currency } });
    const paidCents = inv.paidCents + p.amountCents, full = paidCents >= inv.totalCents;
    await tx.invoice.update({ where: { id: inv.id }, data: { paidCents, ...(full ? { status: "PAID" as const, paidAt: p.paidAt } : {}) } });
    await record(tx, { organizationId, actorId }, { action: "payment.received", summary: `${actorId ? "recorded" : "Stripe confirmed"} ${money(p.amountCents, inv.currency)} for invoice ${inv.number}`, entityType: "invoice", entityId: inv.id, clientId: inv.clientId, projectId: inv.projectId, shared: true });
    return { inv, full };
  });
  if (!result) return null;
  const { inv, full } = result;
  await notify({ organizationId, userIds: await financeUserIds(organizationId), except: actorId ?? undefined, type: "INVOICE", title: full ? `Invoice ${inv.number} is paid` : `Part payment on invoice ${inv.number}`, body: money(p.amountCents, inv.currency), href: `/app/${inv.organization.slug}/invoices/${inv.id}` });
  return { full };
}

export async function recordPayment(ctx: OrgContext, input: z.output<typeof paymentSchema>) {
  if (input.paidAt > addDays(todayUtc(), 1)) throw new AppError("INVALID", "The payment date is in the future.", { paidAt: "This date is in the future" });
  return applyPayment(ctx.org.id, input.invoiceId, { amountCents: input.amount, method: input.method, paidAt: input.paidAt, reference: input.reference }, ctx.user.id);
}

/** Refunds reopen the invoice for the refunded amount. Stripe reports a running total, so this is safe to repeat. */
export async function applyRefund(organizationId: string, stripePaymentIntentId: string, refundedCents: number) {
  await prisma.$transaction(async (tx) => {
    const pay = await tx.payment.findFirst({ where: { stripePaymentIntentId, organizationId } });
    if (!pay) return;
    await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${pay.invoiceId} FOR UPDATE`;
    const fresh = await tx.payment.findUniqueOrThrow({ where: { id: pay.id }, include: { invoice: true } });
    const delta = refundedCents - fresh.refundedCents;
    if (delta <= 0) return;
    await tx.payment.update({ where: { id: pay.id }, data: { refundedCents, status: refundedCents >= pay.amountCents ? "REFUNDED" : "SUCCEEDED" } });
    const inv = fresh.invoice, paidCents = Math.max(0, inv.paidCents - delta), full = paidCents >= inv.totalCents;
    await tx.invoice.update({ where: { id: inv.id }, data: { paidCents, ...(inv.status === "PAID" && !full ? { status: inv.dueDate < todayUtc() ? "OVERDUE" : "SENT", paidAt: null } : {}) } });
    await record(tx, { organizationId, actorId: null }, { action: "payment.refunded", summary: `Stripe refunded ${money(delta, inv.currency)} on invoice ${inv.number}`, entityType: "invoice", entityId: inv.id, clientId: inv.clientId, projectId: inv.projectId, shared: true });
  });
}

export async function financeUserIds(organizationId: string) {
  const staff = await prisma.organizationMember.findMany({ where: { organizationId, role: { not: "CLIENT" } } });
  return staff.filter((m) => resolvePermissions(m.role, m.grants, m.revokes).includes("invoices:manage")).map((m) => m.userId);
}
export { portalUserIds };
