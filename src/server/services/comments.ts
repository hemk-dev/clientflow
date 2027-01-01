import "server-only";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { plainMentions, mentionIds } from "@/lib/mentions";
import type { commentSchema } from "@/lib/validation";
import type { OrgContext } from "../context";
import { forbiddenError, notFoundError } from "../errors";
import { notify } from "../notify";
import { enforceLimit } from "../rate-limit";
import { channels, publish } from "../realtime";
import { findProject, findTask, portalUserIds, projectScope, projectStaff } from "./access";

type Target = { projectId: string; taskId?: string | null; deliverableId?: string | null };

function commentScope(ctx: OrgContext): Prisma.CommentWhereInput {
  return { project: projectScope(ctx), ...(ctx.isClient ? { visibility: "SHARED" as const, OR: [{ taskId: null }, { task: { visibility: "SHARED" as const } }] } : {}) };
}

export function listComments(ctx: OrgContext, t: Target) {
  return ctx.db.comment.findMany({
    where: { AND: [commentScope(ctx), { projectId: t.projectId, taskId: t.taskId ?? null, deliverableId: t.deliverableId ?? null }] },
    orderBy: { createdAt: "asc" }, take: 300,
    include: { author: { select: { id: true, name: true, email: true, image: true } } },
  });
}

export async function addComment(ctx: OrgContext, input: z.output<typeof commentSchema>) {
  await enforceLimit(`comment:${ctx.user.id}`, 60, 300);
  const project = await findProject(ctx, input.projectId);
  // Clients always speak in the open. Task comments can be shared only when the task is; deliverables always are.
  let shared = input.shared || ctx.isClient;
  let about = project.name, staffPath = `/projects/${project.id}?tab=discussion`, clientPath = `/projects/${project.id}?tab=discussion`;
  const involved: (string | null)[] = [];
  if (input.taskId) {
    const task = await findTask(ctx, input.taskId);
    if (task.projectId !== project.id) throw notFoundError("That task");
    shared = shared && task.visibility === "SHARED";
    about = task.title; staffPath = `/tasks/${task.id}`; clientPath = `/projects/${project.id}?tab=tasks`;
    involved.push(task.assigneeId, task.createdById);
  } else if (input.deliverableId) {
    const d = await ctx.db.deliverable.findFirst({ where: { id: input.deliverableId, projectId: project.id } });
    if (!d) throw notFoundError("That deliverable");
    shared = true;
    about = d.title; staffPath = `/projects/${project.id}?tab=milestones&deliverable=${d.id}`; clientPath = `/projects/${project.id}?deliverable=${d.id}`;
  }
  const [staff, portal] = await Promise.all([projectStaff(ctx, project.id), shared ? portalUserIds(ctx, project.clientId) : []]);
  const reachable = new Set([...staff.map((s) => s.id), ...portal]);
  const mentions = mentionIds(input.body).filter((id) => reachable.has(id));
  const comment = await ctx.db.comment.create({
    data: { organizationId: ctx.org.id, projectId: project.id, taskId: input.taskId, deliverableId: input.deliverableId, authorId: ctx.user.id, body: input.body, mentions, visibility: shared ? "SHARED" : "INTERNAL" },
  });

  const earlier = await ctx.db.comment.findMany({ where: { projectId: project.id, taskId: input.taskId, deliverableId: input.deliverableId }, select: { authorId: true }, distinct: ["authorId"] });
  const team = input.taskId ? [] : staff.filter((s) => s.assigned).map((s) => s.id);
  const followers = new Set([...involved, ...earlier.map((e) => e.authorId), ...team].filter((x): x is string => !!x && reachable.has(x)));
  const author = ctx.user.name ?? ctx.user.email, body = plainMentions(input.body).slice(0, 200);
  const onPortal = new Set(portal);
  const send = (ids: string[], type: "MENTION" | "COMMENT", title: string) => Promise.all([
    notify({ organizationId: ctx.org.id, userIds: ids.filter((i) => !onPortal.has(i)), except: ctx.user.id, type, title, body, href: `/app/${ctx.org.slug}${staffPath}` }),
    notify({ organizationId: ctx.org.id, userIds: ids.filter((i) => onPortal.has(i)), except: ctx.user.id, type, title, body, href: `/portal/${ctx.org.slug}${clientPath}` }),
  ]);
  await send(mentions, "MENTION", `${author} mentioned you in ${about}`);
  await send([...new Set([...followers, ...portal])].filter((i) => !mentions.includes(i)), "COMMENT", `${author} commented on ${about}`);
  await publish([channels.project(project.id, "staff"), ...(shared ? [channels.project(project.id, "client")] : [])], "changed");
  return { id: comment.id };
}

export async function deleteComment(ctx: OrgContext, { id }: { id: string }) {
  const c = await ctx.db.comment.findFirst({ where: { AND: [{ id }, commentScope(ctx)] } });
  if (!c) throw notFoundError("That comment");
  if (c.authorId !== ctx.user.id && !ctx.can("projects:manage")) throw forbiddenError();
  await ctx.db.comment.delete({ where: { id } });
  return null;
}
