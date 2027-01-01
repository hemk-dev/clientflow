import "server-only";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { addDays, todayUtc } from "@/lib/format";
import { ORG_STATUS } from "@/lib/labels";
import { listParams, oneOf, type orgStatusSchema, type planSchema } from "@/lib/validation";
import { recordPlatform } from "../activity";
import type { SessionUser } from "../context";
import { prisma } from "../db";
import { AppError, notFoundError } from "../errors";
import { ensurePlans, FREE_KEY } from "./billing";
import { syncPlanToStripe } from "./stripe-billing";

// Everything here crosses tenants on purpose. Callers must have passed requireSuperAdmin or adminAction.
type Params = Record<string, string | string[] | undefined>;
const PAGE_SIZE = 25;
const pages = (n: number) => Math.max(1, Math.ceil(n / PAGE_SIZE));

const monthly = (s: { interval: string; plan: { monthlyCents: number; yearlyCents: number } }) => (s.interval === "YEAR" ? Math.round(s.plan.yearlyCents / 12) : s.plan.monthlyCents);

export async function platformOverview() {
  const since = addDays(todayUtc(), -30), now = todayUtc(), from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const [orgs, suspended, users, active, newOrgs, subs, signups, revenue, projects, recent] = await Promise.all([
    prisma.organization.count(), prisma.organization.count({ where: { status: { not: "ACTIVE" } } }), prisma.user.count(), prisma.user.count({ where: { lastActiveAt: { gte: since } } }),
    prisma.organization.count({ where: { createdAt: { gte: since } } }),
    prisma.subscription.findMany({ include: { plan: true }, where: { organization: { status: "ACTIVE" } } }),
    prisma.$queryRaw<{ month: Date; n: bigint }[]>`SELECT date_trunc('month', "createdAt") AS month, COUNT(*) AS n FROM "Organization" WHERE "createdAt" >= ${from} GROUP BY 1`,
    prisma.$queryRaw<{ month: Date; cents: bigint }[]>`SELECT date_trunc('month', "createdAt") AS month, SUM("amountCents")::bigint AS cents FROM "SubscriptionInvoice" WHERE "status" = 'paid' AND "createdAt" >= ${from} GROUP BY 1`,
    prisma.project.count({ where: { archivedAt: null } }),
    prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 10, include: { actor: { select: { name: true, email: true, image: true } }, organization: { select: { name: true } } } }),
  ]);
  const paying = subs.filter((s) => s.stripeSubscriptionId && (s.status === "ACTIVE" || s.status === "PAST_DUE"));
  const key = (d: Date) => d.toISOString().slice(0, 7);
  const byPlan = new Map<string, number>();
  subs.forEach((s) => byPlan.set(s.plan.name, (byPlan.get(s.plan.name) ?? 0) + 1));
  return {
    orgs, suspended, users, active, newOrgs, projects, recent, mrr: paying.reduce((a, s) => a + monthly(s), 0), paying: paying.length,
    trialing: subs.filter((s) => s.status === "TRIALING" && s.trialEndsAt && s.trialEndsAt > new Date()).length, byPlan: [...byPlan].map(([name, count]) => ({ name, count })),
    months: Array.from({ length: 12 }, (_, i) => {
      const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + i, 1)), k = key(d);
      return { key: k, label: d.toLocaleString("en-US", { month: "short", timeZone: "UTC" }), signups: Number(signups.find((s) => key(s.month) === k)?.n ?? 0), revenue: Number(revenue.find((s) => key(s.month) === k)?.cents ?? 0) };
    }),
  };
}

export async function listOrganizations(sp: Params) {
  const p = listParams(sp, ["createdAt", "name"] as const, "createdAt");
  const where: Prisma.OrganizationWhereInput = {
    status: oneOf(p.get("status"), ORG_STATUS), ...(p.get("plan") ? { subscription: { plan: { key: p.get("plan") } } } : {}),
    ...(p.q ? { OR: [{ name: { contains: p.q, mode: "insensitive" } }, { slug: { contains: p.q, mode: "insensitive" } }, { members: { some: { role: "OWNER", user: { email: { contains: p.q, mode: "insensitive" } } } } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.organization.findMany({ where, orderBy: [{ [p.sort]: p.dir }, { id: "asc" }], take: PAGE_SIZE, skip: (p.page - 1) * PAGE_SIZE, include: { subscription: { include: { plan: true } }, members: { where: { role: "OWNER" }, take: 1, include: { user: { select: { name: true, email: true } } } }, _count: { select: { members: true, clients: true, projects: true } } } }),
    prisma.organization.count({ where }),
  ]);
  return { rows, total, page: p.page, pages: pages(total), sort: p.sort, dir: p.dir };
}

export async function getOrganization(id: string) {
  const org = await prisma.organization.findUnique({
    where: { id },
    include: {
      subscription: { include: { plan: true } }, subscriptionInvoices: { orderBy: { createdAt: "desc" }, take: 12 }, members: { include: { user: { select: { id: true, name: true, email: true, lastActiveAt: true } } }, orderBy: { createdAt: "asc" } },
      activity: { orderBy: { createdAt: "desc" }, take: 20, include: { actor: { select: { name: true, email: true, image: true } } } }, _count: { select: { clients: true, projects: true, tasks: true, invoices: true } },
    },
  });
  if (!org) throw notFoundError("That organization");
  return org;
}

export async function setOrganizationStatus(admin: SessionUser, input: z.output<typeof orgStatusSchema>) {
  const org = await prisma.organization.findUnique({ where: { id: input.organizationId } });
  if (!org) throw notFoundError("That organization");
  await prisma.organization.update({ where: { id: org.id }, data: { status: input.status, statusReason: input.status === "ACTIVE" ? null : input.reason } });
  await recordPlatform(admin.id, { action: "organization.status_changed", summary: `set ${org.name} to ${ORG_STATUS[input.status].label.toLowerCase()}`, entityType: "organization", entityId: org.id, metadata: { from: org.status, to: input.status, reason: input.reason } }, org.id);
  return null;
}

export async function listUsers(sp: Params) {
  const p = listParams(sp, ["createdAt", "name", "email", "lastActiveAt"] as const, "createdAt");
  const where: Prisma.UserWhereInput = p.q ? { OR: [{ name: { contains: p.q, mode: "insensitive" } }, { email: { contains: p.q, mode: "insensitive" } }] } : {};
  const [rows, total] = await Promise.all([
    prisma.user.findMany({ where, orderBy: [p.sort === "lastActiveAt" ? { lastActiveAt: { sort: p.dir, nulls: "last" } } : { [p.sort]: p.dir }, { id: "asc" }], take: PAGE_SIZE, skip: (p.page - 1) * PAGE_SIZE, select: { id: true, name: true, email: true, image: true, emailVerified: true, disabledAt: true, isSuperAdmin: true, lastActiveAt: true, createdAt: true, memberships: { select: { role: true, organization: { select: { id: true, name: true } } } } } }),
    prisma.user.count({ where }),
  ]);
  return { rows, total, page: p.page, pages: pages(total), sort: p.sort, dir: p.dir };
}

export async function setUserDisabled(admin: SessionUser, { id, disabled }: { id: string; disabled: boolean }) {
  if (id === admin.id) throw new AppError("CONFLICT", "You cannot disable your own account.");
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw notFoundError("That user");
  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { disabledAt: disabled ? new Date() : null } }),
    ...(disabled ? [prisma.userSession.deleteMany({ where: { userId: id } })] : []),
  ]);
  await recordPlatform(admin.id, { action: disabled ? "user.disabled" : "user.enabled", summary: `${disabled ? "disabled" : "enabled"} ${user.email}`, entityType: "user", entityId: id });
  return null;
}

export async function listPlans() {
  await ensurePlans();
  return prisma.plan.findMany({ orderBy: { position: "asc" }, include: { _count: { select: { subscriptions: true } } } });
}

export async function updatePlan(admin: SessionUser, input: z.output<typeof planSchema>) {
  const before = await prisma.plan.findUnique({ where: { id: input.id } });
  if (!before) throw notFoundError("That plan");
  const free = before.key === FREE_KEY;
  if (free && (input.monthly > 0 || input.yearly > 0)) throw new AppError("CONFLICT", "This is the fallback plan, so it has to stay free.", { monthly: "Must stay 0" });
  const { id, monthly: monthlyCents, yearly: yearlyCents, features, ...data } = input;
  // New Stripe prices are made before the plan changes, so a Stripe failure leaves the old price in force.
  await syncPlanToStripe({ ...before, monthlyCents, yearlyCents }, { monthly: monthlyCents !== before.monthlyCents, yearly: yearlyCents !== before.yearlyCents });
  await prisma.plan.update({ where: { id }, data: { ...data, monthlyCents, yearlyCents, features: features.split("\n").map((f) => f.trim()).filter(Boolean).slice(0, 12) } });
  await recordPlatform(admin.id, { action: "plan.updated", summary: `updated the ${input.name} plan`, entityType: "plan", entityId: id });
  return null;
}

export async function auditLog(sp: Params, organizationId?: string) {
  const p = listParams(sp, ["createdAt"] as const, "createdAt");
  const where: Prisma.ActivityLogWhereInput = {
    ...(organizationId ? { organizationId } : p.get("org") ? { organizationId: p.get("org") } : {}), ...(p.get("type") ? { entityType: p.get("type") } : {}),
    ...(p.q ? { OR: [{ summary: { contains: p.q, mode: "insensitive" } }, { action: { contains: p.q, mode: "insensitive" } }, { actor: { email: { contains: p.q, mode: "insensitive" } } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.activityLog.findMany({ where, orderBy: [{ createdAt: p.dir }, { id: "asc" }], take: PAGE_SIZE, skip: (p.page - 1) * PAGE_SIZE, include: { actor: { select: { name: true, email: true, image: true } }, organization: { select: { id: true, name: true } } } }),
    prisma.activityLog.count({ where }),
  ]);
  return { rows, total, page: p.page, pages: pages(total), sort: p.sort, dir: p.dir };
}
