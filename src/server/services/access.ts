import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { OrgContext } from "../context";
import { notFoundError } from "../errors";

/** Which projects the caller may see. Every project, task, file and comment query builds on this. */
export function projectScope(ctx: OrgContext): Prisma.ProjectWhereInput {
  if (ctx.isClient) return { clientId: ctx.member.clientId ?? "none", archivedAt: null };
  if (ctx.can("projects:read_all")) return {};
  return { members: { some: { userId: ctx.user.id } } };
}

export function taskScope(ctx: OrgContext): Prisma.TaskWhereInput {
  return { project: projectScope(ctx), ...(ctx.isClient ? { visibility: "SHARED" as const } : {}) };
}

export async function findProject(ctx: OrgContext, id: string) {
  const project = await ctx.db.project.findFirst({ where: { AND: [{ id }, projectScope(ctx)] } });
  if (!project) throw notFoundError("That project");
  return project;
}

export async function findTask(ctx: OrgContext, id: string) {
  const task = await ctx.db.task.findFirst({ where: { AND: [{ id }, taskScope(ctx)] } });
  if (!task) throw notFoundError("That task");
  return task;
}

/** Portal logins that belong to a client. */
export async function portalUserIds(ctx: Pick<OrgContext, "db">, clientId: string) {
  const rows = await ctx.db.organizationMember.findMany({ where: { role: "CLIENT", clientId }, select: { userId: true } });
  return rows.map((r) => r.userId);
}

/** Staff who can open a project: those assigned to it, plus anyone whose role sees everything. */
export async function projectStaff(ctx: Pick<OrgContext, "db">, projectId: string) {
  const { resolvePermissions } = await import("@/lib/permissions");
  const [members, assigned] = await Promise.all([
    ctx.db.organizationMember.findMany({ where: { role: { not: "CLIENT" } }, include: { user: { select: { id: true, name: true, email: true, image: true } } } }),
    ctx.db.projectMember.findMany({ where: { projectId }, select: { userId: true } }),
  ]);
  const on = new Set(assigned.map((a) => a.userId));
  return members
    .filter((m) => on.has(m.userId) || resolvePermissions(m.role, m.grants, m.revokes).includes("projects:read_all"))
    .map((m) => ({ id: m.user.id, name: m.user.name ?? m.user.email, image: m.user.image, assigned: on.has(m.userId) }));
}
