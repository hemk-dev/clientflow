import "server-only";
import { addDays, date, todayUtc } from "@/lib/format";
import { prisma } from "../db";
import { appUrl } from "../env";
import { mail } from "../email/templates";
import { notify } from "../notify";
import { financeUserIds } from "../services/invoices";
import { storage } from "../storage";
import { dispatchMail } from "./dispatch";

// Every job is safe to run twice on the same day: each one checks or records what it already did.
const day = (d: Date) => d.toISOString().slice(0, 10);
const MAX_REMINDERS = 6;

/** Flips unpaid invoices to OVERDUE and tells the people who handle money. */
export async function markOverdue() {
  const rows = await prisma.invoice.findMany({ where: { status: "SENT", dueDate: { lt: todayUtc() }, organization: { status: "ACTIVE" } }, include: { organization: true, client: true }, take: 1000 });
  for (const i of rows) {
    const { count } = await prisma.invoice.updateMany({ where: { id: i.id, status: "SENT" }, data: { status: "OVERDUE" } });
    if (count) await notify({ organizationId: i.organizationId, userIds: await financeUserIds(i.organizationId), type: "INVOICE", title: `Invoice ${i.number} is overdue`, body: i.client.companyName ?? i.client.name, href: `/app/${i.organization.slug}/invoices/${i.id}`, dedupe: `overdue:${i.id}` });
  }
  return rows.length;
}

/** Three days before the due date, the day after it, then weekly. */
export function reminderDue(i: { dueDate: Date; sentAt: Date | null; lastReminderAt: Date | null; reminderCount: number }, today = todayUtc()) {
  if (i.reminderCount >= MAX_REMINDERS) return null;
  const daysLeft = Math.round((i.dueDate.getTime() - today.getTime()) / 86_400_000);
  const since = i.lastReminderAt ? (today.getTime() - new Date(day(i.lastReminderAt)).getTime()) / 86_400_000 : Infinity;
  if (daysLeft === 3) return since >= 1 && (!i.sentAt || day(i.sentAt) !== day(today)) ? "reminder" as const : null;
  if (daysLeft < 0) {
    const sinceDue = i.lastReminderAt && i.lastReminderAt > i.dueDate ? since : Infinity;
    return sinceDue >= 7 ? "overdue" as const : null;
  }
  return null;
}

export async function sendInvoiceReminders() {
  const rows = await prisma.invoice.findMany({ where: { status: { in: ["SENT", "OVERDUE"] }, dueDate: { lte: addDays(todayUtc(), 3) }, reminderCount: { lt: MAX_REMINDERS }, organization: { status: "ACTIVE" } }, include: { organization: true, client: true }, take: 1000 });
  let sent = 0;
  for (const i of rows) {
    const kind = reminderDue(i);
    if (!kind) continue;
    // Claim it first. A parallel run then sees the new count and skips.
    const { count } = await prisma.invoice.updateMany({ where: { id: i.id, reminderCount: i.reminderCount }, data: { reminderCount: { increment: 1 }, lastReminderAt: new Date() } });
    if (!count) continue;
    const users = await prisma.organizationMember.findMany({ where: { organizationId: i.organizationId, role: "CLIENT", clientId: i.clientId }, include: { user: { select: { email: true } } } });
    const to = users.length ? users.map((u) => u.user.email) : i.client.email ? [i.client.email] : [];
    for (const email of to) await dispatchMail({ to: email, ...mail.invoice({ org: i.organization.name, number: i.number, total: i.totalCents - i.paidCents, due: i.dueDate, currency: i.currency, url: appUrl(`/portal/${i.organization.slug}/invoices/${i.id}`), kind }) });
    sent += to.length;
  }
  return sent;
}

/** One heads-up the day before, one the day after a missed date. */
export async function notifyDeadlines() {
  const today = todayUtc(), tomorrow = addDays(today, 1), yesterday = addDays(today, -1);
  const live = { archivedAt: null, organization: { status: "ACTIVE" as const } };
  const tasks = await prisma.task.findMany({ where: { status: { not: "COMPLETED" }, assigneeId: { not: null }, dueDate: { in: [tomorrow, yesterday] }, project: live }, include: { project: true, organization: true }, take: 5000 });
  for (const t of tasks) {
    const late = t.dueDate! < today;
    await notify({ organizationId: t.organizationId, userIds: [t.assigneeId], type: "DEADLINE", title: `${late ? "Overdue" : "Due tomorrow"}: ${t.title}`, body: t.project.name, href: `/app/${t.organization.slug}/tasks/${t.id}`, dedupe: `task-${late ? "late" : "soon"}:${t.id}:${day(t.dueDate!)}` });
  }
  const projects = await prisma.project.findMany({ where: { ...live, status: { in: ["ACTIVE", "PLANNING"] }, deadline: { equals: addDays(today, 3) } }, include: { organization: true, members: true }, take: 2000 });
  for (const p of projects) {
    await notify({ organizationId: p.organizationId, userIds: p.members.map((m) => m.userId), type: "DEADLINE", title: `${p.name} is due ${date(p.deadline)}`, href: `/app/${p.organization.slug}/projects/${p.id}`, dedupe: `project-soon:${p.id}:${day(p.deadline!)}` });
  }
  return tasks.length + projects.length;
}

export async function notifyTrials() {
  const from = addDays(todayUtc(), 3);
  const subs = await prisma.subscription.findMany({ where: { status: "TRIALING", stripeSubscriptionId: null, trialEndsAt: { gte: from, lt: addDays(from, 1) } }, include: { plan: true, organization: { include: { members: { where: { role: "OWNER" } } } } } });
  for (const s of subs) {
    await notify({ organizationId: s.organizationId, userIds: s.organization.members.map((m) => m.userId), type: "INVOICE", title: `Your ${s.plan.name} trial ends in 3 days`, body: "Choose a plan to keep its limits. Nothing is deleted if you stay on the free plan.", href: `/app/${s.organization.slug}/settings/billing`, dedupe: `trial:${s.id}:${day(s.trialEndsAt!)}` });
  }
  return subs.length;
}

/** Removes abandoned uploads and expired security records. */
export async function cleanUp() {
  const now = new Date(), stale = await prisma.attachment.findMany({ where: { status: "PENDING", createdAt: { lt: addDays(now, -1) } }, select: { id: true, storageKey: true }, take: 1000 });
  if (stale.length) {
    await storage().remove(stale.map((s) => s.storageKey));
    await prisma.attachment.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
  }
  await prisma.rateLimit.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.userSession.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.authToken.deleteMany({ where: { expiresAt: { lt: addDays(now, -7) } } });
  await prisma.emailLog.deleteMany({ where: { createdAt: { lt: addDays(now, -90) } } });
  return stale.length;
}
