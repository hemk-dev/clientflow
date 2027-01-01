import "server-only";
import { addDays, todayUtc } from "@/lib/format";
import type { OrgContext } from "../context";
import { prisma } from "../db";
import { projectScope, taskScope } from "./access";
import { statusWhere } from "./invoices";
import { completion } from "./projects";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
type Row = { month: Date; cents: bigint };
const utcMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 1));
const keyOf = (d: Date) => d.toISOString().slice(0, 7);

/** Money received (less refunds), money invoiced and cost of logged time, per calendar month. */
export async function monthlyFinance(ctx: OrgContext, from: Date, months: number) {
  const to = utcMonth(from.getUTCFullYear(), from.getUTCMonth() + months), org = ctx.org.id;
  const [received, invoiced, cost] = await Promise.all([
    prisma.$queryRaw<Row[]>`SELECT date_trunc('month', "paidAt") AS month, SUM("amountCents" - "refundedCents")::bigint AS cents FROM "Payment" WHERE "organizationId" = ${org} AND "paidAt" >= ${from} AND "paidAt" < ${to} GROUP BY 1`,
    prisma.$queryRaw<Row[]>`SELECT date_trunc('month', "issueDate") AS month, SUM("totalCents")::bigint AS cents FROM "Invoice" WHERE "organizationId" = ${org} AND "status" NOT IN ('DRAFT', 'VOID') AND "issueDate" >= ${from} AND "issueDate" < ${to} GROUP BY 1`,
    prisma.$queryRaw<Row[]>`SELECT date_trunc('month', "workedOn") AS month, SUM("costCents")::bigint AS cents FROM "TimeEntry" WHERE "organizationId" = ${org} AND "workedOn" >= ${from} AND "workedOn" < ${to} GROUP BY 1`,
  ]);
  const index = (rows: Row[]) => new Map(rows.map((r) => [keyOf(r.month), Number(r.cents)]));
  const [r, i, c] = [index(received), index(invoiced), index(cost)];
  return Array.from({ length: months }, (_, n) => {
    const d = utcMonth(from.getUTCFullYear(), from.getUTCMonth() + n), k = keyOf(d);
    return { key: k, label: MONTHS[d.getUTCMonth()], received: r.get(k) ?? 0, invoiced: i.get(k) ?? 0, cost: c.get(k) ?? 0 };
  });
}

export async function outstanding(ctx: OrgContext) {
  const [open, overdue] = await Promise.all([
    ctx.db.invoice.aggregate({ where: { status: { in: ["SENT", "OVERDUE"] } }, _sum: { totalCents: true, paidCents: true }, _count: true }),
    ctx.db.invoice.aggregate({ where: statusWhere("OVERDUE"), _sum: { totalCents: true, paidCents: true }, _count: true }),
  ]);
  const due = (a: typeof open) => (a._sum.totalCents ?? 0) - (a._sum.paidCents ?? 0);
  return { openCents: due(open), openCount: open._count, overdueCents: due(overdue), overdueCount: overdue._count };
}

export async function dashboard(ctx: OrgContext) {
  const today = todayUtc(), finance = ctx.can("invoices:read");
  const scope = projectScope(ctx), mine = { AND: [taskScope(ctx), { assigneeId: ctx.user.id, status: { not: "COMPLETED" as const }, project: { archivedAt: null } }] };
  const [clients, activeProjects, allOpen, overdueTasks, myTasks, projects, activity, money, months, reviews] = await Promise.all([
    ctx.can("clients:read") ? ctx.db.client.count({ where: { archivedAt: null } }) : null,
    ctx.db.project.count({ where: { AND: [scope, { status: "ACTIVE", archivedAt: null }] } }),
    ctx.db.task.count({ where: { AND: [taskScope(ctx), { status: { not: "COMPLETED" }, project: { archivedAt: null } }] } }),
    ctx.db.task.count({ where: { AND: [taskScope(ctx), { status: { not: "COMPLETED" }, dueDate: { lt: today }, project: { archivedAt: null } }] } }),
    ctx.db.task.findMany({ where: mine, orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { priority: "desc" }], take: 7, include: { project: { select: { name: true } } } }),
    ctx.db.project.findMany({ where: { AND: [scope, { status: { in: ["ACTIVE", "PLANNING"] }, archivedAt: null }] }, orderBy: [{ deadline: { sort: "asc", nulls: "last" } }], take: 5, include: { client: { select: { name: true, companyName: true } }, tasks: { select: { status: true } }, milestones: { select: { completedAt: true } } } }),
    ctx.db.activityLog.findMany({ where: ctx.can("projects:read_all") ? (finance ? {} : { entityType: { notIn: ["invoice", "subscription"] } }) : { project: scope }, orderBy: { createdAt: "desc" }, take: 8, include: { actor: { select: { name: true, email: true, image: true } } } }),
    finance ? outstanding(ctx) : null,
    finance ? monthlyFinance(ctx, utcMonth(today.getUTCFullYear(), today.getUTCMonth() - 11), 12) : null,
    ctx.db.deliverable.findMany({ where: { project: { AND: [scope, { archivedAt: null }] }, status: { in: ["IN_REVIEW", "REVISION_REQUESTED"] } }, orderBy: { updatedAt: "desc" }, take: 5, include: { project: { select: { id: true, name: true } } } }),
  ]);
  return { clients, activeProjects, allOpen, overdueTasks, myTasks, projects: projects.map((p) => ({ ...p, progress: completion(p) })), activity, money, months, reviews };
}

export async function reports(ctx: OrgContext, year: number) {
  const from = utcMonth(year, 0), to = utcMonth(year + 1, 0), org = ctx.org.id;
  const [months, previous, statuses, late, profit, owed, team, clients, first] = await Promise.all([
    monthlyFinance(ctx, from, 12),
    monthlyFinance(ctx, utcMonth(year - 1, 0), 12),
    ctx.db.project.groupBy({ by: ["status"], where: { archivedAt: null }, _count: true }),
    ctx.db.project.count({ where: { archivedAt: null, status: { not: "COMPLETED" }, deadline: { lt: todayUtc() } } }),
    projectProfit(ctx),
    outstanding(ctx),
    teamReport(ctx, from, to),
    prisma.$queryRaw<{ id: string; name: string; cents: bigint }[]>`
      SELECT c."id", COALESCE(c."companyName", c."name") AS name, SUM(p."amountCents" - p."refundedCents")::bigint AS cents
      FROM "Payment" p JOIN "Invoice" i ON i."id" = p."invoiceId" JOIN "Client" c ON c."id" = i."clientId"
      WHERE p."organizationId" = ${org} AND p."paidAt" >= ${from} AND p."paidAt" < ${to} GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 6`,
    ctx.db.invoice.findFirst({ orderBy: { issueDate: "asc" }, select: { issueDate: true } }),
  ]);
  const sum = (rows: typeof months) => rows.reduce((a, m) => ({ received: a.received + m.received, invoiced: a.invoiced + m.invoiced, cost: a.cost + m.cost }), { received: 0, invoiced: 0, cost: 0 });
  const thisYear = new Date().getUTCFullYear(), start = Math.min(first?.issueDate.getUTCFullYear() ?? thisYear, thisYear);
  return {
    year, months, totals: sum(months), previous: sum(previous), owed, late, profit, team,
    statuses: Object.fromEntries(statuses.map((s) => [s.status, s._count])) as Partial<Record<string, number>>,
    clients: clients.map((c) => ({ ...c, cents: Number(c.cents) })),
    years: Array.from({ length: thisYear - start + 1 }, (_, i) => thisYear - i),
  };
}

/** Lifetime figures per project: what was billed and collected, less the cost of time logged on its tasks. */
export async function projectProfit(ctx: OrgContext) {
  const rows = await prisma.$queryRaw<{ id: string; name: string; client: string; budget: number; billed: bigint | null; received: bigint | null; cost: bigint | null; minutes: bigint | null }[]>`
    SELECT p."id", p."name", COALESCE(c."companyName", c."name") AS client, p."budgetCents" AS budget, i.billed, i.received, t.cost, t.minutes
    FROM "Project" p JOIN "Client" c ON c."id" = p."clientId"
    LEFT JOIN (SELECT "projectId", SUM("totalCents" - "taxCents")::bigint AS billed, SUM("paidCents")::bigint AS received FROM "Invoice" WHERE "organizationId" = ${ctx.org.id} AND "status" NOT IN ('DRAFT', 'VOID') GROUP BY 1) i ON i."projectId" = p."id"
    LEFT JOIN (SELECT k."projectId", SUM(e."costCents")::bigint AS cost, SUM(e."minutes")::bigint AS minutes FROM "TimeEntry" e JOIN "Task" k ON k."id" = e."taskId" WHERE e."organizationId" = ${ctx.org.id} GROUP BY 1) t ON t."projectId" = p."id"
    WHERE p."organizationId" = ${ctx.org.id} ORDER BY i.billed DESC NULLS LAST, p."createdAt" DESC LIMIT 100`;
  return rows.map((r) => {
    const billed = Number(r.billed ?? 0), cost = Number(r.cost ?? 0);
    return { id: r.id, name: r.name, client: r.client, budget: r.budget, billed, received: Number(r.received ?? 0), cost, minutes: Number(r.minutes ?? 0), profit: billed - cost, margin: billed > 0 ? Math.round(((billed - cost) / billed) * 100) : null };
  });
}

/** Load is open estimated work against one week of capacity. */
export async function teamReport(ctx: OrgContext, from: Date, to: Date) {
  const today = todayUtc();
  const [members, open, overdue, done, late, time] = await Promise.all([
    ctx.db.organizationMember.findMany({ where: { role: { not: "CLIENT" } }, include: { user: { select: { id: true, name: true, email: true, image: true, lastActiveAt: true } } }, orderBy: { createdAt: "asc" } }),
    ctx.db.task.groupBy({ by: ["assigneeId"], where: { status: { not: "COMPLETED" }, project: { archivedAt: null } }, _count: true, _sum: { estimateMinutes: true } }),
    ctx.db.task.groupBy({ by: ["assigneeId"], where: { status: { not: "COMPLETED" }, dueDate: { lt: today }, project: { archivedAt: null } }, _count: true }),
    ctx.db.task.groupBy({ by: ["completedById"], where: { completedAt: { gte: from, lt: to } }, _count: true }),
    prisma.$queryRaw<{ id: string; n: bigint }[]>`SELECT "completedById" AS id, COUNT(*) AS n FROM "Task" WHERE "organizationId" = ${ctx.org.id} AND "completedById" IS NOT NULL AND "completedAt" >= ${from} AND "completedAt" < ${to} AND "dueDate" IS NOT NULL AND "completedAt" >= "dueDate" + interval '1 day' GROUP BY 1`,
    ctx.db.timeEntry.groupBy({ by: ["userId"], where: { workedOn: { gte: from, lt: to } }, _sum: { minutes: true } }),
  ]);
  return members.map((m) => {
    const o = open.find((x) => x.assigneeId === m.userId), completed = done.find((x) => x.completedById === m.userId)?._count ?? 0;
    const openMinutes = o?._sum.estimateMinutes ?? 0;
    return {
      memberId: m.id, userId: m.userId, name: m.user.name ?? m.user.email, email: m.user.email, image: m.user.image, role: m.role, jobTitle: m.jobTitle, lastActiveAt: m.user.lastActiveAt, weeklyHours: m.weeklyHours,
      openTasks: o?._count ?? 0, openMinutes, overdue: overdue.find((x) => x.assigneeId === m.userId)?._count ?? 0, completed,
      onTime: completed ? Math.round(((completed - Number(late.find((l) => l.id === m.userId)?.n ?? 0)) / completed) * 100) : null,
      loggedMinutes: time.find((x) => x.userId === m.userId)?._sum.minutes ?? 0, load: m.weeklyHours > 0 ? Math.round((openMinutes / 60 / m.weeklyHours) * 100) : 0,
    };
  });
}

/** What a client sees first in the portal. */
export async function portalHome(ctx: OrgContext) {
  const scope = projectScope(ctx);
  const [projects, reviews, invoices, activity] = await Promise.all([
    ctx.db.project.findMany({ where: scope, orderBy: [{ status: "asc" }, { createdAt: "desc" }], include: { tasks: { select: { status: true } }, milestones: { orderBy: { position: "asc" } } } }),
    ctx.db.deliverable.findMany({ where: { project: scope, status: "IN_REVIEW" }, include: { project: { select: { id: true, name: true } } }, orderBy: { submittedAt: "asc" } }),
    ctx.db.invoice.findMany({ where: { clientId: ctx.member.clientId ?? "none", status: { in: ["SENT", "OVERDUE"] } }, orderBy: { dueDate: "asc" } }),
    ctx.db.activityLog.findMany({ where: { visibility: "SHARED", OR: [{ project: scope }, { clientId: ctx.member.clientId ?? "none" }] }, orderBy: { createdAt: "desc" }, take: 8, include: { actor: { select: { name: true, email: true, image: true } } } }),
  ]);
  return { projects: projects.map((p) => ({ ...p, progress: completion(p) })), reviews, invoices, activity };
}

export const lastDays = (n: number) => ({ from: addDays(todayUtc(), -n), to: addDays(todayUtc(), 1) });
