import "server-only";
import type { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { Prisma } from "@/generated/prisma/client";
import { ALL_PERMISSIONS, canAssignRole, ROLE_LABELS } from "@/lib/permissions";
import { slugify } from "@/lib/utils";
import type { createOrgSchema, inviteClientSchema, inviteSchema, memberSchema, orgSettingsSchema } from "@/lib/validation";
import { record } from "../activity";
import type { OrgContext, SessionUser } from "../context";
import { prisma } from "../db";
import { sendMail } from "../email";
import { mail } from "../email/templates";
import { appUrl } from "../env";
import { AppError, forbiddenError, notFoundError } from "../errors";
import { notify } from "../notify";
import { enforceLimit } from "../rate-limit";
import { hashToken, newToken } from "../tokens";
import { assertRoom, trialSubscription } from "./billing";

const INVITE_DAYS = 7;

export async function createOrganization(user: SessionUser, input: z.output<typeof createOrgSchema>) {
  await enforceLimit(`org:${user.id}`, 10, 86_400);
  const base = slugify(input.name) || "workspace";
  const subscription = await trialSubscription();
  for (let attempt = 0; ; attempt++) {
    const slug = attempt === 0 ? base : `${base.slice(0, 34)}-${newToken().replace(/[^a-z0-9]/gi, "").slice(0, 5).toLowerCase()}`;
    try {
      return await prisma.$transaction(async (tx) => {
        const org = await tx.organization.create({
          data: { ...input, slug, billingEmail: user.email, members: { create: { userId: user.id, role: "OWNER" } }, subscription: { create: subscription } },
        });
        await record(tx, { organizationId: org.id, actorId: user.id }, { action: "organization.created", summary: `created the workspace ${org.name}`, entityType: "organization", entityId: org.id });
        return { slug: org.slug };
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      throw e;
    }
  }
}

export async function updateOrganization(ctx: OrgContext, input: z.output<typeof orgSettingsSchema>) {
  const { defaultTax, ...data } = input;
  if (data.currency !== ctx.org.currency && (await ctx.db.invoice.count()) > 0) {
    throw new AppError("CONFLICT", "The currency cannot change once invoices exist.", { currency: "Fixed once invoices exist" });
  }
  await prisma.organization.update({ where: { id: ctx.org.id }, data: { ...data, defaultTaxBps: defaultTax } });
  await record(ctx.db, who(ctx), { action: "organization.updated", summary: "updated the workspace settings", entityType: "organization", entityId: ctx.org.id });
  return null;
}

export const who = (ctx: OrgContext) => ({ organizationId: ctx.org.id, actorId: ctx.user.id });

/** Creates (or renews) an invitation and returns its link. The old link stops working. */
export async function issueInvitation(ctx: OrgContext, i: { email: string; role: Role; clientId?: string | null }) {
  const token = newToken();
  const data = { role: i.role, clientId: i.clientId ?? null, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000), invitedById: ctx.user.id };
  const pending = await ctx.db.invitation.findFirst({ where: { email: i.email, status: "PENDING" } });
  const row = pending ? await ctx.db.invitation.update({ where: { id: pending.id }, data }) : await ctx.db.invitation.create({ data: { ...data, organizationId: ctx.org.id, email: i.email } });
  return { id: row.id, url: appUrl(`/invite/${token}`) };
}

async function invite(ctx: OrgContext, i: { email: string; role: Role; clientId?: string }) {
  await enforceLimit(`invite:${ctx.org.id}`, 100, 86_400);
  const already = await ctx.db.organizationMember.findFirst({ where: { user: { email: i.email } } });
  if (already) throw new AppError("CONFLICT", "That person is already in this workspace.", { email: "Already in this workspace" });
  const { id, url } = await issueInvitation(ctx, i);
  await sendMail({ to: i.email, ...mail.invite(ctx.org.name, ctx.user.name ?? ctx.user.email, ROLE_LABELS[i.role], url) });
  await record(ctx.db, who(ctx), { action: "member.invited", summary: `invited ${i.email} as ${ROLE_LABELS[i.role].toLowerCase()}`, entityType: "invitation", entityId: id, clientId: i.clientId });
  return null;
}

export async function inviteMember(ctx: OrgContext, input: z.output<typeof inviteSchema>) {
  if (!canAssignRole(ctx.member.role, input.role)) throw forbiddenError();
  const renewing = await ctx.db.invitation.findFirst({ where: { email: input.email, status: "PENDING", role: { not: "CLIENT" }, expiresAt: { gt: new Date() } } });
  if (!renewing) await assertRoom(ctx, "members");
  return invite(ctx, input);
}

export async function inviteClientUser(ctx: OrgContext, input: z.output<typeof inviteClientSchema>) {
  const client = await ctx.db.client.findFirst({ where: { id: input.clientId, archivedAt: null } });
  if (!client) throw notFoundError("That client");
  return invite(ctx, { email: input.email, role: "CLIENT", clientId: client.id });
}

export async function revokeInvitation(ctx: OrgContext, { id }: { id: string }) {
  const row = await ctx.db.invitation.findFirst({ where: { id, status: "PENDING" } });
  if (!row) throw notFoundError("That invitation");
  if (!ctx.can(row.role === "CLIENT" ? "clients:manage" : "team:manage")) throw forbiddenError();
  await ctx.db.invitation.update({ where: { id }, data: { status: "REVOKED" } });
  await record(ctx.db, who(ctx), { action: "invitation.revoked", summary: `revoked the invitation for ${row.email}`, entityType: "invitation", entityId: id });
  return null;
}

export async function findInvitation(token: string) {
  const row = await prisma.invitation.findUnique({ where: { tokenHash: hashToken(token) }, include: { organization: true, invitedBy: { select: { name: true, email: true } } } });
  return row && row.status === "PENDING" && row.expiresAt > new Date() && row.organization.status === "ACTIVE" ? row : null;
}

export async function acceptInvitation(user: SessionUser, { token }: { token: string }) {
  const row = await findInvitation(token);
  if (!row) throw new AppError("NOT_FOUND", "This invitation has expired or was withdrawn. Ask for a new one.");
  if (row.email !== user.email.toLowerCase()) throw new AppError("FORBIDDEN", `This invitation is for ${row.email}. Sign in with that address to accept it.`);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.invitation.updateMany({ where: { id: row.id, status: "PENDING" }, data: { status: "ACCEPTED" } });
    if (!count) throw new AppError("CONFLICT", "This invitation was already used.");
    await tx.organizationMember.upsert({
      where: { organizationId_userId: { organizationId: row.organizationId, userId: user.id } },
      create: { organizationId: row.organizationId, userId: user.id, role: row.role, clientId: row.clientId }, update: {},
    });
    await record(tx, { organizationId: row.organizationId, actorId: user.id }, { action: "member.joined", summary: row.role === "CLIENT" ? "joined the client portal" : "joined the workspace", entityType: "user", entityId: user.id, clientId: row.clientId });
  });
  await notify({ organizationId: row.organizationId, userIds: [row.invitedById], except: user.id, type: "TEAM", title: `${user.name ?? user.email} accepted your invitation`, href: row.clientId ? `/app/${row.organization.slug}/clients/${row.clientId}` : `/app/${row.organization.slug}/team` });
  return { href: row.role === "CLIENT" ? `/portal/${row.organization.slug}` : `/app/${row.organization.slug}` };
}

/** Locks the organization row so two owners cannot demote each other at the same moment. */
async function keepAnOwner(tx: { $queryRaw: typeof prisma.$queryRaw; organizationMember: { count: (a: { where: Prisma.OrganizationMemberWhereInput }) => Promise<number> } }, organizationId: string, memberId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE`;
  const others = await tx.organizationMember.count({ where: { organizationId, role: "OWNER", id: { not: memberId } } });
  if (!others) throw new AppError("CONFLICT", "A workspace needs at least one owner. Make someone else an owner first.");
}

export async function updateMember(ctx: OrgContext, input: z.output<typeof memberSchema>) {
  const m = await ctx.db.organizationMember.findFirst({ where: { id: input.memberId, role: { not: "CLIENT" } }, include: { user: true } });
  if (!m) throw notFoundError("That person");
  const roleChanged = m.role !== input.role;
  const known = (list: string[]) => ALL_PERMISSIONS.filter((p) => list.includes(p));
  const grants = known(input.grants), revokes = known(input.revokes).filter((p) => !grants.includes(p));
  const permsChanged = grants.join() !== m.grants.join() || revokes.join() !== m.revokes.join();
  if (!canAssignRole(ctx.member.role, m.role) || !canAssignRole(ctx.member.role, input.role)) throw forbiddenError();
  if (m.userId === ctx.user.id && permsChanged) throw new AppError("FORBIDDEN", "You cannot change your own permissions.");
  // Nobody can hand out access they do not have.
  if (grants.some((p) => !m.grants.includes(p) && !ctx.can(p))) throw forbiddenError();
  await prisma.$transaction(async (tx) => {
    if (m.role === "OWNER" && roleChanged) await keepAnOwner(tx, ctx.org.id, m.id);
    await tx.organizationMember.update({
      where: { id: m.id, organizationId: ctx.org.id },
      data: { role: input.role, jobTitle: input.jobTitle, hourlyCostCents: input.hourlyCost, weeklyHours: input.weeklyHours, grants, revokes },
    });
    await record(tx, who(ctx), {
      action: roleChanged || permsChanged ? "member.access_changed" : "member.updated", entityType: "member", entityId: m.id, metadata: { from: m.role, to: input.role, grants, revokes },
      summary: roleChanged ? `changed ${m.user.name ?? m.user.email} from ${ROLE_LABELS[m.role].toLowerCase()} to ${ROLE_LABELS[input.role].toLowerCase()}` : `updated ${m.user.name ?? m.user.email}'s profile`,
    });
  });
  return null;
}

/** Removes someone, or lets a person leave. Their open tasks become unassigned. */
export async function removeMember(ctx: OrgContext, { id }: { id: string }) {
  const m = await ctx.db.organizationMember.findFirst({ where: { id }, include: { user: true } });
  if (!m) throw notFoundError("That person");
  const leaving = m.userId === ctx.user.id;
  const allowed = leaving || (m.role === "CLIENT" ? ctx.can("clients:manage") : ctx.can("team:manage") && canAssignRole(ctx.member.role, m.role));
  if (!allowed) throw forbiddenError();
  await prisma.$transaction(async (tx) => {
    if (m.role === "OWNER") await keepAnOwner(tx, ctx.org.id, m.id);
    const where = { organizationId: ctx.org.id, userId: m.userId };
    await tx.projectMember.deleteMany({ where });
    await tx.task.updateMany({ where: { organizationId: ctx.org.id, assigneeId: m.userId, status: { not: "COMPLETED" } }, data: { assigneeId: null } });
    await tx.client.updateMany({ where: { organizationId: ctx.org.id, ownerId: m.userId }, data: { ownerId: null } });
    await tx.organizationMember.delete({ where: { id: m.id } });
    await record(tx, who(ctx), { action: "member.removed", summary: leaving ? "left the workspace" : `removed ${m.user.name ?? m.user.email}`, entityType: "member", entityId: m.id, clientId: m.clientId });
  });
  return { left: leaving };
}
