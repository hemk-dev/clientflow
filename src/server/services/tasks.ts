import "server-only";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { TaskStatus } from "@/generated/prisma/enums";
import { addDays, hours, todayUtc } from "@/lib/format";
import { TASK_PRIORITY, TASK_STATUS } from "@/lib/labels";
import { listParams, oneOf, type moveTaskSchema, type taskSchema, type timeSchema } from "@/lib/validation";
import { record } from "../activity";
import type { OrgContext } from "../context";
import { AppError, forbiddenError, notFoundError } from "../errors";
import { notify } from "../notify";
import { channels, publish } from "../realtime";
import { findProject, findTask, taskScope } from "./access";
import { dropFiles } from "./files";
import { who } from "./organizations";

const PAGE_SIZE = 50;
const SORTS = ["dueDate", "createdAt", "title", "priority", "status"] as const;
const DEADLINES = { overdue: 1, today: 1, week: 1, none: 1 };
type Params = Record<string, string | string[] | undefined>;

export const taskCard = {
  assignee: { select: { id: true, name: true, email: true, image: true } },
  project: { select: { id: true, name: true } },
  subtasks: { select: { done: true } },
  _count: { select: { comments: true, blockedBy: { where: { dependsOn: { status: { not: "COMPLETED" } } } } } },
} satisfies Prisma.TaskInclude;
export type TaskCard = Prisma.TaskGetPayload<{ include: typeof taskCard }>;

function taskFilter(ctx: OrgContext, p: ReturnType<typeof listParams>): Prisma.TaskWhereInput {
  const due = oneOf(p.get("due"), DEADLINES);
  const today = todayUtc();
  const assignee = p.get("assignee");
  const dueDate = { overdue: { lt: today }, today: { equals: today }, week: { gte: today, lte: addDays(today, 7) }, none: null }[due ?? "none"];
  return {
    AND: [taskScope(ctx), {
      project: { archivedAt: null, ...(p.get("project") ? { id: p.get("project") } : {}) },
      assigneeId: assignee === "me" ? ctx.user.id : assignee === "none" ? null : assignee,
      priority: oneOf(p.get("priority"), TASK_PRIORITY),
      status: due === "overdue" ? { not: "COMPLETED" } : oneOf(p.get("status"), TASK_STATUS),
      ...(due ? { dueDate } : {}),
      ...(p.q ? { title: { contains: p.q, mode: "insensitive" as const } } : {}),
    }],
  };
}

export async function listTasks(ctx: OrgContext, sp: Params) {
  const p = listParams(sp, SORTS, "dueDate", "asc");
  const where = taskFilter(ctx, p);
  const [rows, total] = await Promise.all([
    ctx.db.task.findMany({ where, include: taskCard, take: PAGE_SIZE, skip: (p.page - 1) * PAGE_SIZE, orderBy: [p.sort === "dueDate" ? { dueDate: { sort: p.dir, nulls: "last" } } : { [p.sort]: p.dir }, { id: "asc" }] }),
    ctx.db.task.count({ where }),
  ]);
  return { rows, total, page: p.page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), sort: p.sort, dir: p.dir };
}

/** Open work is shown in full. Finished work is capped, because it only grows. */
export async function boardTasks(ctx: OrgContext, sp: Params) {
  const where = taskFilter(ctx, listParams(sp, SORTS, "dueDate"));
  const [open, done] = await Promise.all([
    ctx.db.task.findMany({ where: { AND: [where, { status: { not: "COMPLETED" } }] }, include: taskCard, orderBy: [{ position: "asc" }, { id: "asc" }], take: 500 }),
    ctx.db.task.findMany({ where: { AND: [where, { status: "COMPLETED" }] }, include: taskCard, orderBy: [{ completedAt: "desc" }], take: 30 }),
  ]);
  return [...open, ...done.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))];
}

export async function getTask(ctx: OrgContext, id: string) {
  const task = await ctx.db.task.findFirst({
    where: { AND: [{ id }, taskScope(ctx)] },
    include: {
      assignee: { select: { id: true, name: true, email: true, image: true } }, createdBy: { select: { name: true, email: true } },
      project: { select: { id: true, name: true, clientId: true } }, milestone: { select: { id: true, title: true } },
      subtasks: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
      blockedBy: { include: { dependsOn: { select: { id: true, title: true, status: true } } } },
      blocks: { include: { task: { select: { id: true, title: true, status: true } } } },
      attachments: { where: { status: "READY", ...(ctx.isClient ? { visibility: "SHARED" } : {}) }, orderBy: { createdAt: "desc" }, include: { uploadedBy: { select: { name: true, email: true } } } },
      timeEntries: { orderBy: { workedOn: "desc" }, include: { user: { select: { id: true, name: true, email: true } } } },
    },
  });
  if (!task) throw notFoundError("That task");
  return task;
}

/** Puts unassigned people on the project first, which only project managers may do. */
async function checkAssignee(ctx: OrgContext, projectId: string, assigneeId: string | null) {
  if (!assigneeId) return;
  const m = await ctx.db.organizationMember.findFirst({ where: { userId: assigneeId, role: { not: "CLIENT" } } });
  if (!m) throw new AppError("INVALID", "Choose someone from your team.", { assigneeId: "Choose someone from your team" });
  if (await ctx.db.projectMember.findFirst({ where: { projectId, userId: assigneeId } })) return;
  if (!ctx.can("projects:manage")) throw new AppError("FORBIDDEN", "That person is not on this project yet. Ask a manager to add them.", { assigneeId: "Not on this project" });
  await ctx.db.projectMember.createMany({ data: [{ organizationId: ctx.org.id, projectId, userId: assigneeId }], skipDuplicates: true });
}

async function checkMilestone(ctx: OrgContext, projectId: string, milestoneId: string | null) {
  if (milestoneId && !(await ctx.db.milestone.findFirst({ where: { id: milestoneId, projectId } }))) throw new AppError("INVALID", "That milestone belongs to another project.", { milestoneId: "Choose a milestone from this project" });
}

async function assertUnblocked(ctx: OrgContext, taskId: string) {
  const open = await ctx.db.taskDependency.findFirst({ where: { taskId, dependsOn: { status: { not: "COMPLETED" } } }, include: { dependsOn: { select: { title: true } } } });
  if (open) throw new AppError("CONFLICT", `Finish "${open.dependsOn.title}" first. This task depends on it.`);
}

const tell = (projectId: string, shared: boolean) => publish([channels.project(projectId, "staff"), ...(shared ? [channels.project(projectId, "client")] : [])], "changed");

const assigned = (ctx: OrgContext, t: { id: string; title: string; assigneeId: string | null }, project: string) =>
  notify({ organizationId: ctx.org.id, userIds: [t.assigneeId], except: ctx.user.id, type: "TASK_ASSIGNED", title: `Assigned to you: ${t.title}`, body: project, href: `/app/${ctx.org.slug}/tasks/${t.id}` });

export async function createTask(ctx: OrgContext, input: z.output<typeof taskSchema>) {
  const project = await findProject(ctx, input.projectId);
  if (project.archivedAt) throw new AppError("CONFLICT", "This project is archived. Restore it to add tasks.");
  await checkAssignee(ctx, project.id, input.assigneeId);
  await checkMilestone(ctx, project.id, input.milestoneId);
  const { estimateHours, shared, ...data } = input;
  const last = await ctx.db.task.aggregate({ where: { status: data.status }, _max: { position: true } });
  const done = data.status === "COMPLETED";
  const task = await ctx.db.$transaction(async (tx) => {
    const t = await tx.task.create({
      data: { ...data, organizationId: ctx.org.id, createdById: ctx.user.id, visibility: shared ? "SHARED" : "INTERNAL", estimateMinutes: Math.round((estimateHours * 60) / 100), position: (last._max.position ?? 0) + 1000, completedAt: done ? new Date() : null, completedById: done ? ctx.user.id : null },
    });
    await record(tx, who(ctx), { action: "task.created", summary: `added the task ${t.title}`, entityType: "task", entityId: t.id, projectId: project.id, clientId: project.clientId, shared });
    return t;
  });
  await assigned(ctx, task, project.name);
  await tell(project.id, shared);
  return { id: task.id };
}

function statusPatch(ctx: OrgContext, from: TaskStatus, to: TaskStatus) {
  if (from === to) return {};
  return to === "COMPLETED" ? { completedAt: new Date(), completedById: ctx.user.id } : { completedAt: null, completedById: null };
}

export async function updateTask(ctx: OrgContext, { id, values }: { id: string; values: z.output<typeof taskSchema> }) {
  const before = await findTask(ctx, id);
  // A task keeps its project: comments, files and logged time belong there.
  const project = await findProject(ctx, before.projectId);
  const { estimateHours, shared, projectId: _ignored, ...data } = values;
  void _ignored;
  if (data.assigneeId !== before.assigneeId) await checkAssignee(ctx, project.id, data.assigneeId);
  await checkMilestone(ctx, project.id, data.milestoneId);
  if (data.status === "COMPLETED" && before.status !== "COMPLETED") await assertUnblocked(ctx, id);
  const moved = before.status !== data.status;
  await ctx.db.$transaction(async (tx) => {
    await tx.task.update({ where: { id }, data: { ...data, ...statusPatch(ctx, before.status, data.status), visibility: shared ? "SHARED" : "INTERNAL", estimateMinutes: Math.round((estimateHours * 60) / 100) } });
    if (shared !== (before.visibility === "SHARED")) await tx.attachment.updateMany({ where: { taskId: id }, data: { visibility: shared ? "SHARED" : "INTERNAL" } });
    await record(tx, who(ctx), {
      action: moved ? "task.status_changed" : "task.updated", entityType: "task", entityId: id, projectId: project.id, clientId: project.clientId, shared: moved && shared,
      summary: moved ? `moved ${data.title} to ${TASK_STATUS[data.status].label.toLowerCase()}` : `updated ${data.title}`,
    });
  });
  if (data.assigneeId !== before.assigneeId) await assigned(ctx, { id, title: data.title, assigneeId: data.assigneeId }, project.name);
  await tell(project.id, shared || before.visibility === "SHARED");
  return { id };
}

/** Drag and drop. Positions are midpoints between neighbours; the column is renumbered when they run out of room. */
export async function moveTask(ctx: OrgContext, input: z.output<typeof moveTaskSchema>) {
  const task = await findTask(ctx, input.id);
  if (input.status === "COMPLETED" && task.status !== "COMPLETED") await assertUnblocked(ctx, task.id);
  await ctx.db.$transaction(async (tx) => {
    const at = async (id: string | null) => (id && id !== task.id ? (await tx.task.findFirst({ where: { id, status: input.status }, select: { position: true } }))?.position : undefined);
    let before = await at(input.beforeId), after = await at(input.afterId);
    if (before !== undefined && after !== undefined && after - before < 1e-6) {
      const column = await tx.task.findMany({ where: { status: input.status, id: { not: task.id } }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true } });
      for (const [i, t] of column.entries()) await tx.task.update({ where: { id: t.id }, data: { position: (i + 1) * 1000 } });
      before = await at(input.beforeId); after = await at(input.afterId);
    }
    let position: number;
    if (before !== undefined && after !== undefined) position = (before + after) / 2;
    else if (before !== undefined) position = before + 1000;
    else if (after !== undefined) position = after - 1000;
    else position = ((await tx.task.aggregate({ where: { status: input.status }, _max: { position: true } }))._max.position ?? 0) + 1000;
    await tx.task.update({ where: { id: task.id }, data: { status: input.status, position, ...statusPatch(ctx, task.status, input.status) } });
    if (task.status !== input.status) {
      await record(tx, who(ctx), { action: "task.status_changed", summary: `moved ${task.title} to ${TASK_STATUS[input.status].label.toLowerCase()}`, entityType: "task", entityId: task.id, projectId: task.projectId, shared: task.visibility === "SHARED" });
    }
  });
  await tell(task.projectId, task.visibility === "SHARED");
  return null;
}

export async function deleteTask(ctx: OrgContext, { id }: { id: string }) {
  const task = await findTask(ctx, id);
  if (!ctx.can("projects:manage") && task.createdById !== ctx.user.id) throw new AppError("FORBIDDEN", "Only the person who created this task, or a manager, can delete it.");
  await dropFiles(ctx, { taskId: id });
  await ctx.db.task.delete({ where: { id } });
  await record(ctx.db, who(ctx), { action: "task.deleted", summary: `deleted the task ${task.title}`, entityType: "task", entityId: id, projectId: task.projectId });
  await tell(task.projectId, task.visibility === "SHARED");
  return null;
}

// ── Subtasks

export async function addSubtask(ctx: OrgContext, { taskId, title }: { taskId: string; title: string }) {
  await findTask(ctx, taskId);
  const position = await ctx.db.subtask.count({ where: { taskId } });
  if (position >= 100) throw new AppError("LIMIT", "A task can have up to 100 subtasks.");
  await ctx.db.subtask.create({ data: { taskId, title, position, organizationId: ctx.org.id } });
  return null;
}
async function findSubtask(ctx: OrgContext, id: string) {
  const s = await ctx.db.subtask.findFirst({ where: { id, task: taskScope(ctx) } });
  if (!s) throw notFoundError("That subtask");
  return s;
}
export async function toggleSubtask(ctx: OrgContext, { id, done }: { id: string; done: boolean }) {
  await findSubtask(ctx, id);
  await ctx.db.subtask.update({ where: { id }, data: { done } });
  return null;
}
export async function deleteSubtask(ctx: OrgContext, { id }: { id: string }) {
  await findSubtask(ctx, id);
  await ctx.db.subtask.delete({ where: { id } });
  return null;
}

// ── Dependencies

export async function addDependency(ctx: OrgContext, { taskId, dependsOnId }: { taskId: string; dependsOnId: string }) {
  const [task, dep] = await Promise.all([findTask(ctx, taskId), findTask(ctx, dependsOnId)]);
  if (task.projectId !== dep.projectId) throw new AppError("INVALID", "Both tasks must be in the same project.");
  // Walk up from the new prerequisite. Meeting the task again would close a loop.
  const edges = await ctx.db.taskDependency.findMany({ where: { task: { projectId: task.projectId } }, select: { taskId: true, dependsOnId: true } });
  if (createsCycle(edges, taskId, dependsOnId)) throw new AppError("CONFLICT", "These tasks would end up waiting for each other.");
  await ctx.db.taskDependency.createMany({ data: [{ organizationId: ctx.org.id, taskId, dependsOnId }], skipDuplicates: true });
  return null;
}
export function createsCycle(edges: { taskId: string; dependsOnId: string }[], taskId: string, dependsOnId: string) {
  const stack = [dependsOnId], seen = new Set<string>();
  while (stack.length) {
    const at = stack.pop()!;
    if (at === taskId) return true;
    if (seen.has(at)) continue;
    seen.add(at);
    for (const e of edges) if (e.taskId === at) stack.push(e.dependsOnId);
  }
  return false;
}
export async function removeDependency(ctx: OrgContext, { taskId, dependsOnId }: { taskId: string; dependsOnId: string }) {
  await findTask(ctx, taskId);
  await ctx.db.taskDependency.deleteMany({ where: { taskId, dependsOnId } });
  return null;
}

// ── Time

export async function logTime(ctx: OrgContext, input: z.output<typeof timeSchema>) {
  const task = await findTask(ctx, input.taskId);
  const minutes = Math.round((input.hours * 60) / 100);
  await ctx.db.timeEntry.create({
    data: { organizationId: ctx.org.id, taskId: task.id, userId: ctx.user.id, minutes, costCents: Math.round((minutes * ctx.member.hourlyCostCents) / 60), note: input.note, workedOn: input.workedOn },
  });
  await record(ctx.db, who(ctx), { action: "time.logged", summary: `logged ${hours(minutes)} on ${task.title}`, entityType: "task", entityId: task.id, projectId: task.projectId });
  return null;
}
export async function deleteTime(ctx: OrgContext, { id }: { id: string }) {
  const t = await ctx.db.timeEntry.findFirst({ where: { id, task: taskScope(ctx) } });
  if (!t) throw notFoundError("That time entry");
  if (t.userId !== ctx.user.id && !ctx.can("projects:manage")) throw forbiddenError();
  await ctx.db.timeEntry.delete({ where: { id } });
  return null;
}
