import "server-only";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { PROJECT_STATUS } from "@/lib/labels";
import { listParams, oneOf, type deliverableSchema, type milestoneSchema, type projectSchema, type reviewSchema } from "@/lib/validation";
import { record } from "../activity";
import type { OrgContext } from "../context";
import { AppError, forbiddenError, notFoundError } from "../errors";
import { notify } from "../notify";
import { channels, publish } from "../realtime";
import { findProject, portalUserIds, projectScope } from "./access";
import { assertRoom } from "./billing";
import { dropFiles } from "./files";
import { who } from "./organizations";

const PAGE_SIZE = 18;
const SORTS = ["createdAt", "name", "deadline", "status", "budgetCents"] as const;

/** Share of finished tasks. A project without tasks is measured by its milestones, and a completed one is always 100. */
export function completion(p: { status: string; tasks: { status: string }[]; milestones?: { completedAt: Date | null }[] }) {
  if (p.status === "COMPLETED") return 100;
  if (p.tasks.length) return Math.round((p.tasks.filter((t) => t.status === "COMPLETED").length / p.tasks.length) * 100);
  const m = p.milestones ?? [];
  return m.length ? Math.round((m.filter((x) => x.completedAt).length / m.length) * 100) : 0;
}

export async function listProjects(ctx: OrgContext, sp: Record<string, string | string[] | undefined>) {
  const p = listParams(sp, SORTS, "createdAt", sp.sort === "deadline" || sp.sort === "name" ? "asc" : "desc");
  const status = oneOf(p.get("status"), PROJECT_STATUS);
  const archived = p.get("archived") === "1";
  const where: Prisma.ProjectWhereInput = {
    AND: [projectScope(ctx), {
      archivedAt: archived ? { not: null } : null, status, clientId: p.get("client"),
      ...(p.q ? { OR: [{ name: { contains: p.q, mode: "insensitive" } }, { client: { companyName: { contains: p.q, mode: "insensitive" } } }, { client: { name: { contains: p.q, mode: "insensitive" } } }] } : {}),
    }],
  };
  const [rows, total] = await Promise.all([
    ctx.db.project.findMany({
      where, take: PAGE_SIZE, skip: (p.page - 1) * PAGE_SIZE,
      orderBy: [p.sort === "deadline" ? { deadline: { sort: p.dir, nulls: "last" } } : { [p.sort]: p.dir }, { id: "asc" }],
      include: { client: { select: { name: true, companyName: true } }, tasks: { select: { status: true } }, milestones: { select: { completedAt: true } }, members: { include: { user: { select: { id: true, name: true, email: true, image: true } } } } },
    }),
    ctx.db.project.count({ where }),
  ]);
  return { rows: rows.map((r) => ({ ...r, progress: completion(r) })), total, page: p.page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), sort: p.sort, dir: p.dir, filtered: !!(p.q || status || p.get("client") || archived) };
}

export async function getProject(ctx: OrgContext, id: string) {
  const project = await ctx.db.project.findFirst({
    where: { AND: [{ id }, projectScope(ctx)] },
    include: {
      client: { select: { id: true, name: true, companyName: true } },
      members: { include: { user: { select: { id: true, name: true, email: true, image: true, title: true } } }, orderBy: [{ isLead: "desc" }, { createdAt: "asc" }] },
      milestones: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
      deliverables: { orderBy: { createdAt: "asc" }, include: { _count: { select: { comments: true, attachments: { where: { status: "READY" } } } } } },
      tasks: { select: { status: true, milestoneId: true } },
    },
  });
  if (!project) throw notFoundError("That project");
  return { ...project, progress: completion(project) };
}

export async function createProject(ctx: OrgContext, input: z.output<typeof projectSchema>) {
  await assertRoom(ctx, "projects");
  const client = await ctx.db.client.findFirst({ where: { id: input.clientId, archivedAt: null } });
  if (!client) throw new AppError("INVALID", "Choose a client.", { clientId: "Choose a client" });
  const { budget, ...data } = input;
  const project = await ctx.db.$transaction(async (tx) => {
    const p = await tx.project.create({
      data: { ...data, budgetCents: budget, organizationId: ctx.org.id, completedAt: data.status === "COMPLETED" ? new Date() : null },
    });
    await tx.projectMember.create({ data: { organizationId: ctx.org.id, projectId: p.id, userId: ctx.user.id, isLead: true } });
    await record(tx, who(ctx), { action: "project.created", summary: `created the project ${p.name}`, entityType: "project", entityId: p.id, projectId: p.id, clientId: p.clientId, shared: true });
    return p;
  });
  return { id: project.id };
}

export async function updateProject(ctx: OrgContext, { id, values }: { id: string; values: z.output<typeof projectSchema> }) {
  const before = await findProject(ctx, id);
  const { budget, clientId, ...data } = values;
  if (clientId !== before.clientId) {
    if (await ctx.db.invoice.count({ where: { projectId: id } })) throw new AppError("CONFLICT", "This project has invoices, so its client cannot change.", { clientId: "Fixed once invoices exist" });
    if (!(await ctx.db.client.findFirst({ where: { id: clientId, archivedAt: null } }))) throw new AppError("INVALID", "Choose a client.", { clientId: "Choose a client" });
  }
  const moved = before.status !== data.status;
  await ctx.db.$transaction(async (tx) => {
    await tx.project.update({ where: { id }, data: { ...data, clientId, budgetCents: budget, completedAt: data.status === "COMPLETED" ? before.completedAt ?? new Date() : null } });
    await record(tx, who(ctx), {
      action: moved ? "project.status_changed" : "project.updated", entityType: "project", entityId: id, projectId: id, clientId, shared: moved,
      summary: moved ? `moved ${data.name} to ${PROJECT_STATUS[data.status].label.toLowerCase()}` : `updated ${data.name}`,
    });
  });
  if (moved) {
    const title = `${data.name} is now ${PROJECT_STATUS[data.status].label.toLowerCase()}`;
    const team = await ctx.db.projectMember.findMany({ where: { projectId: id }, select: { userId: true } });
    await notify({ organizationId: ctx.org.id, userIds: team.map((t) => t.userId), except: ctx.user.id, type: "PROJECT", title, href: `/app/${ctx.org.slug}/projects/${id}` });
    await notify({ organizationId: ctx.org.id, userIds: await portalUserIds(ctx, clientId), type: "PROJECT", title, href: `/portal/${ctx.org.slug}/projects/${id}` });
  }
  return { id };
}

export async function setProjectArchived(ctx: OrgContext, { id, archived }: { id: string; archived: boolean }) {
  const p = await findProject(ctx, id);
  if (!archived && p.archivedAt) await assertRoom(ctx, "projects");
  await ctx.db.project.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
  await record(ctx.db, who(ctx), { action: archived ? "project.archived" : "project.restored", summary: `${archived ? "archived" : "restored"} ${p.name}`, entityType: "project", entityId: id, projectId: id, clientId: p.clientId });
  return null;
}

export async function setProjectMember(ctx: OrgContext, { projectId, userId, on }: { projectId: string; userId: string; on: boolean }) {
  const p = await findProject(ctx, projectId);
  const m = await ctx.db.organizationMember.findFirst({ where: { userId, role: { not: "CLIENT" } }, include: { user: true } });
  if (!m) throw notFoundError("That person");
  const name = m.user.name ?? m.user.email;
  if (on) await ctx.db.projectMember.createMany({ data: [{ organizationId: ctx.org.id, projectId, userId }], skipDuplicates: true });
  else {
    await ctx.db.projectMember.deleteMany({ where: { projectId, userId } });
    await ctx.db.task.updateMany({ where: { projectId, assigneeId: userId, status: { not: "COMPLETED" } }, data: { assigneeId: null } });
  }
  await record(ctx.db, who(ctx), { action: on ? "project.member_added" : "project.member_removed", summary: on ? `added ${name} to ${p.name}` : `removed ${name} from ${p.name}`, entityType: "project", entityId: projectId, projectId, clientId: p.clientId });
  if (on) await notify({ organizationId: ctx.org.id, userIds: [userId], except: ctx.user.id, type: "PROJECT", title: `You were added to ${p.name}`, href: `/app/${ctx.org.slug}/projects/${projectId}` });
  return null;
}

// ── Milestones

export async function saveMilestone(ctx: OrgContext, { id, values }: { id: string | null; values: z.output<typeof milestoneSchema> }) {
  const p = await findProject(ctx, values.projectId);
  if (id) {
    const { count } = await ctx.db.milestone.updateMany({ where: { id, projectId: p.id }, data: { title: values.title, description: values.description, dueDate: values.dueDate } });
    if (!count) throw notFoundError("That milestone");
    return null;
  }
  const m = await ctx.db.milestone.create({ data: { ...values, organizationId: ctx.org.id, position: await ctx.db.milestone.count({ where: { projectId: p.id } }) } });
  await record(ctx.db, who(ctx), { action: "milestone.created", summary: `added the milestone ${m.title}`, entityType: "milestone", entityId: m.id, projectId: p.id, clientId: p.clientId, shared: true });
  return null;
}

export async function toggleMilestone(ctx: OrgContext, { id, done }: { id: string; done: boolean }) {
  const m = await ctx.db.milestone.findFirst({ where: { id }, include: { project: true } });
  if (!m) throw notFoundError("That milestone");
  await findProject(ctx, m.projectId);
  await ctx.db.milestone.update({ where: { id }, data: { completedAt: done ? new Date() : null } });
  await record(ctx.db, who(ctx), { action: done ? "milestone.completed" : "milestone.reopened", summary: `${done ? "completed" : "reopened"} the milestone ${m.title}`, entityType: "milestone", entityId: id, projectId: m.projectId, clientId: m.project.clientId, shared: true });
  if (done) await notify({ organizationId: ctx.org.id, userIds: await portalUserIds(ctx, m.project.clientId), type: "PROJECT", title: `Milestone reached: ${m.title}`, body: m.project.name, href: `/portal/${ctx.org.slug}/projects/${m.projectId}` });
  return null;
}

export async function deleteMilestone(ctx: OrgContext, { id }: { id: string }) {
  const m = await ctx.db.milestone.findFirst({ where: { id } });
  if (!m) throw notFoundError("That milestone");
  await findProject(ctx, m.projectId);
  await ctx.db.milestone.delete({ where: { id } });
  return null;
}

// ── Deliverables

export async function saveDeliverable(ctx: OrgContext, { id, values }: { id: string | null; values: z.output<typeof deliverableSchema> }) {
  const p = await findProject(ctx, values.projectId);
  if (values.milestoneId && !(await ctx.db.milestone.findFirst({ where: { id: values.milestoneId, projectId: p.id } }))) throw notFoundError("That milestone");
  if (id) {
    const { count } = await ctx.db.deliverable.updateMany({ where: { id, projectId: p.id }, data: { title: values.title, description: values.description, milestoneId: values.milestoneId } });
    if (!count) throw notFoundError("That deliverable");
    return { id };
  }
  const d = await ctx.db.deliverable.create({ data: { ...values, organizationId: ctx.org.id } });
  await record(ctx.db, who(ctx), { action: "deliverable.created", summary: `added the deliverable ${d.title}`, entityType: "deliverable", entityId: d.id, projectId: p.id, clientId: p.clientId, shared: true });
  return { id: d.id };
}

async function loadDeliverable(ctx: OrgContext, id: string) {
  const d = await ctx.db.deliverable.findFirst({ where: { id, project: projectScope(ctx) }, include: { project: true } });
  if (!d) throw notFoundError("That deliverable");
  return d;
}

/** Hands a deliverable to the client for a decision. */
export async function submitDeliverable(ctx: OrgContext, { id }: { id: string }) {
  const d = await loadDeliverable(ctx, id);
  if (d.status === "APPROVED" || d.status === "IN_REVIEW") throw new AppError("CONFLICT", d.status === "APPROVED" ? "The client has already approved this." : "This is already waiting for the client.");
  await ctx.db.deliverable.update({ where: { id }, data: { status: "IN_REVIEW", submittedAt: new Date(), reviewNote: null, reviewedAt: null, reviewedById: null } });
  await record(ctx.db, who(ctx), { action: "deliverable.submitted", summary: `sent ${d.title} for approval`, entityType: "deliverable", entityId: id, projectId: d.projectId, clientId: d.project.clientId, shared: true });
  await notify({ organizationId: ctx.org.id, userIds: await portalUserIds(ctx, d.project.clientId), type: "DELIVERABLE", title: `${d.title} is ready for your review`, body: d.project.name, href: `/portal/${ctx.org.slug}/projects/${d.projectId}?deliverable=${id}` });
  await publish([channels.project(d.projectId, "staff"), channels.project(d.projectId, "client")], "changed");
  return null;
}

/** The client decides. A project manager may record a decision given by phone or email. */
export async function reviewDeliverable(ctx: OrgContext, input: z.output<typeof reviewSchema>) {
  const d = await loadDeliverable(ctx, input.id);
  if (!ctx.isClient && !ctx.can("projects:manage")) throw forbiddenError();
  // Guarded by status, so two reviewers cannot both decide.
  const { count } = await ctx.db.deliverable.updateMany({ where: { id: d.id, status: "IN_REVIEW" }, data: { status: input.decision, reviewNote: input.note, reviewedAt: new Date(), reviewedById: ctx.user.id } });
  if (!count) throw new AppError("CONFLICT", "This deliverable is not waiting for a review.");
  const approved = input.decision === "APPROVED";
  const onBehalf = ctx.isClient ? "" : " on the client's behalf";
  await record(ctx.db, who(ctx), { action: approved ? "deliverable.approved" : "deliverable.revision_requested", summary: `${approved ? "approved" : "requested changes to"} ${d.title}${onBehalf}`, entityType: "deliverable", entityId: d.id, projectId: d.projectId, clientId: d.project.clientId, shared: true });
  const team = await ctx.db.projectMember.findMany({ where: { projectId: d.projectId }, select: { userId: true } });
  await notify({ organizationId: ctx.org.id, userIds: team.map((t) => t.userId), except: ctx.user.id, type: "DELIVERABLE", title: `${d.title}: ${approved ? "approved" : "changes requested"}`, body: input.note ?? d.project.name, href: `/app/${ctx.org.slug}/projects/${d.projectId}?tab=milestones&deliverable=${d.id}` });
  await publish([channels.project(d.projectId, "staff"), channels.project(d.projectId, "client")], "changed");
  return null;
}

export async function deleteDeliverable(ctx: OrgContext, { id }: { id: string }) {
  const d = await loadDeliverable(ctx, id);
  if (d.status === "APPROVED") throw new AppError("CONFLICT", "Approved deliverables are kept as a record.");
  await dropFiles(ctx, { deliverableId: id });
  await ctx.db.deliverable.delete({ where: { id } });
  return null;
}
