import "server-only";
import type { Plan, Subscription } from "@/generated/prisma/client";
import { addDays, todayUtc } from "@/lib/format";
import { DEFAULT_PLANS } from "@/lib/plans";
import type { OrgContext } from "../context";
import { prisma } from "../db";
import { AppError } from "../errors";

export const FREE_KEY = "free";
const TRIAL_KEY = "studio";

/** Creates the plans on first use, so a fresh database works without a manual seed. Never overwrites admin edits. */
export async function ensurePlans() {
  const existing = await prisma.plan.count();
  if (!existing) await prisma.plan.createMany({ data: DEFAULT_PLANS, skipDuplicates: true });
}

export async function trialSubscription() {
  await ensurePlans();
  const trial = await prisma.plan.findUnique({ where: { key: TRIAL_KEY } });
  const plan = trial && trial.trialDays > 0 ? trial : await prisma.plan.findUniqueOrThrow({ where: { key: FREE_KEY } });
  return plan.trialDays > 0
    ? { planId: plan.id, status: "TRIALING" as const, trialEndsAt: addDays(todayUtc(), plan.trialDays + 1) }
    : { planId: plan.id, status: "ACTIVE" as const };
}

export type Entitlement = { plan: Plan; subscription: Subscription | null; chosen: Plan | null; trialDaysLeft: number | null; lapsed: boolean };

/** The plan whose limits apply right now. A lapsed trial or canceled subscription falls back to the free plan; no data is removed. */
export async function getEntitlement(organizationId: string): Promise<Entitlement> {
  await ensurePlans();
  const row = await prisma.subscription.findUnique({ where: { organizationId }, include: { plan: true } });
  const now = new Date();
  const trialing = row?.status === "TRIALING" && !!row.trialEndsAt && row.trialEndsAt > now;
  // Past-due subscriptions keep access while Stripe retries the card.
  const live = trialing || row?.status === "ACTIVE" || row?.status === "PAST_DUE";
  const free = live ? null : await prisma.plan.findUniqueOrThrow({ where: { key: FREE_KEY } });
  const { plan: chosen = null, ...subscription } = row ?? {};
  return {
    plan: free ?? chosen!, chosen, subscription: row ? (subscription as Subscription) : null, lapsed: !live,
    trialDaysLeft: trialing ? Math.max(0, Math.ceil((row.trialEndsAt!.getTime() - now.getTime()) / 86_400_000)) : null,
  };
}

export type Resource = "members" | "clients" | "projects" | "storage";

export async function getUsage(ctx: Pick<OrgContext, "db">) {
  const [staff, invited, clients, projects, storage] = await Promise.all([
    ctx.db.organizationMember.count({ where: { role: { not: "CLIENT" } } }),
    ctx.db.invitation.count({ where: { role: { not: "CLIENT" }, status: "PENDING", expiresAt: { gt: new Date() } } }),
    ctx.db.client.count({ where: { archivedAt: null } }),
    ctx.db.project.count({ where: { archivedAt: null } }),
    ctx.db.attachment.aggregate({ _sum: { sizeBytes: true } }),
  ]);
  return { members: staff + invited, clients, projects, storage: storage._sum.sizeBytes ?? 0 };
}

export function limitsOf(plan: Plan): Record<Resource, number | null> {
  return { members: plan.maxMembers, clients: plan.maxClients, projects: plan.maxProjects, storage: plan.maxStorageMb === null ? null : plan.maxStorageMb * 1024 * 1024 };
}

const NOUN: Record<Resource, string> = { members: "team members", clients: "active clients", projects: "active projects", storage: "file storage" };

export async function assertRoom(ctx: OrgContext, resource: Resource, adding = 1) {
  const [{ plan }, usage] = await Promise.all([getEntitlement(ctx.org.id), getUsage(ctx)]);
  const max = limitsOf(plan)[resource];
  if (max !== null && usage[resource] + adding > max) {
    throw new AppError("LIMIT", resource === "storage"
      ? `That file does not fit in the storage included with the ${plan.name} plan. Delete some files or upgrade.`
      : `The ${plan.name} plan includes ${max} ${NOUN[resource]}. Archive one or upgrade to add more.`);
  }
}
