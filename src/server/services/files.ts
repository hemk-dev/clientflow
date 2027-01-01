import "server-only";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { contentMatchesType, extensionOf, MAX_FILE_BYTES, typeForName } from "@/lib/files";
import { bytes } from "@/lib/format";
import { listParams, type uploadSchema } from "@/lib/validation";
import { record } from "../activity";
import type { OrgContext } from "../context";
import { AppError, forbiddenError, notFoundError } from "../errors";
import { notify } from "../notify";
import { storage } from "../storage";
import { findProject, findTask, portalUserIds, projectScope } from "./access";
import { assertRoom } from "./billing";
import { who } from "./organizations";

const PAGE_SIZE = 30;
const SORTS = ["createdAt", "name", "sizeBytes"] as const;

/** Files the caller may open: in a project they can see, and for portal users only those shared with them. */
function fileScope(ctx: OrgContext): Prisma.AttachmentWhereInput {
  return { status: "READY", project: projectScope(ctx), ...(ctx.isClient ? { visibility: "SHARED" as const, OR: [{ taskId: null }, { task: { visibility: "SHARED" as const } }] } : {}) };
}

/** Step 1: check everything that can be checked up front, and reserve the space. */
export async function startUpload(ctx: OrgContext, input: z.output<typeof uploadSchema>) {
  if (!ctx.isClient && !ctx.can("files:manage")) throw forbiddenError();
  const project = await findProject(ctx, input.projectId);
  const contentType = typeForName(input.name);
  if (!contentType) throw new AppError("INVALID", "That file type is not supported. Use images, PDFs, Office documents, text or ZIP files.");
  if (input.size > MAX_FILE_BYTES) throw new AppError("INVALID", `Files can be up to ${bytes(MAX_FILE_BYTES)}.`);
  let shared = input.shared || ctx.isClient;
  if (input.taskId) {
    const task = await findTask(ctx, input.taskId);
    if (task.projectId !== project.id) throw notFoundError("That task");
    shared = task.visibility === "SHARED";
  }
  if (input.deliverableId) {
    if (!(await ctx.db.deliverable.findFirst({ where: { id: input.deliverableId, projectId: project.id } }))) throw notFoundError("That deliverable");
    shared = true;
  }
  await assertRoom(ctx, "storage", input.size);
  // The key is random: names never decide where a file lives.
  const storageKey = `${ctx.org.id}/${project.id}/${randomUUID()}.${extensionOf(input.name)}`;
  const file = await ctx.db.attachment.create({
    data: { organizationId: ctx.org.id, projectId: project.id, taskId: input.taskId, deliverableId: input.deliverableId, uploadedById: ctx.user.id, name: input.name.replace(/[\u0000-\u001f/\\]/g, "_"), storageKey, contentType, sizeBytes: input.size, visibility: shared ? "SHARED" : "INTERNAL" },
  });
  return { id: file.id, url: await storage().uploadUrl(storageKey, contentType, input.size), contentType };
}

/** Step 2: trust nothing the browser said. The stored bytes decide whether the file becomes visible. */
export async function finishUpload(ctx: OrgContext, { id }: { id: string }) {
  const file = await ctx.db.attachment.findFirst({ where: { id, uploadedById: ctx.user.id, status: "PENDING" }, include: { project: true } });
  if (!file) throw notFoundError("That upload");
  const found = await storage().inspect(file.storageKey);
  const problem = !found ? "The upload did not finish. Try again." : found.size !== file.sizeBytes ? "The uploaded file is incomplete. Try again." : !contentMatchesType(found.head, file.contentType) ? "The contents of this file do not match its type." : null;
  if (problem) {
    if (found) await storage().remove([file.storageKey]);
    await ctx.db.attachment.delete({ where: { id } });
    throw new AppError("INVALID", problem);
  }
  await ctx.db.attachment.update({ where: { id }, data: { status: "READY" } });
  const shared = file.visibility === "SHARED";
  await record(ctx.db, who(ctx), { action: "file.uploaded", summary: `uploaded ${file.name}`, entityType: "file", entityId: id, projectId: file.projectId, clientId: file.project.clientId, shared });
  if (ctx.isClient) {
    const team = await ctx.db.projectMember.findMany({ where: { projectId: file.projectId }, select: { userId: true } });
    await notify({ organizationId: ctx.org.id, userIds: team.map((t) => t.userId), type: "COMMENT", title: `${ctx.user.name ?? "Your client"} uploaded ${file.name}`, body: file.project.name, href: `/app/${ctx.org.slug}/projects/${file.projectId}?tab=files` });
  } else if (shared) {
    await notify({ organizationId: ctx.org.id, userIds: await portalUserIds(ctx, file.project.clientId), type: "COMMENT", title: `New file: ${file.name}`, body: file.project.name, href: `/portal/${ctx.org.slug}/projects/${file.projectId}` });
  }
  return { id };
}

export async function findFile(ctx: OrgContext, id: string) {
  const file = await ctx.db.attachment.findFirst({ where: { AND: [{ id }, fileScope(ctx)] } });
  if (!file) throw notFoundError("That file");
  return file;
}

export async function listFiles(ctx: OrgContext, sp: Record<string, string | string[] | undefined>) {
  const p = listParams(sp, SORTS, "createdAt");
  const where: Prisma.AttachmentWhereInput = {
    AND: [fileScope(ctx), {
      projectId: p.get("project"), ...(p.get("client") ? { project: { clientId: p.get("client") } } : {}),
      ...(p.q ? { name: { contains: p.q, mode: "insensitive" } } : {}),
    }],
  };
  const [rows, total] = await Promise.all([
    ctx.db.attachment.findMany({
      where, orderBy: [{ [p.sort]: p.dir }, { id: "asc" }], take: PAGE_SIZE, skip: (p.page - 1) * PAGE_SIZE,
      include: { uploadedBy: { select: { name: true, email: true } }, project: { select: { id: true, name: true, client: { select: { name: true, companyName: true } } } }, task: { select: { id: true, title: true } }, deliverable: { select: { title: true } } },
    }),
    ctx.db.attachment.count({ where }),
  ]);
  return { rows, total, page: p.page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), sort: p.sort, dir: p.dir };
}

export async function setFileShared(ctx: OrgContext, { id, shared }: { id: string; shared: boolean }) {
  const f = await findFile(ctx, id);
  if (f.taskId || f.deliverableId) throw new AppError("CONFLICT", "This file follows the visibility of the task or deliverable it belongs to.");
  await ctx.db.attachment.update({ where: { id }, data: { visibility: shared ? "SHARED" : "INTERNAL" } });
  await record(ctx.db, who(ctx), { action: "file.visibility_changed", summary: `${shared ? "shared" : "stopped sharing"} ${f.name} with the client`, entityType: "file", entityId: id, projectId: f.projectId });
  return null;
}

export async function deleteFile(ctx: OrgContext, { id }: { id: string }) {
  const f = await findFile(ctx, id);
  if (ctx.isClient ? f.uploadedById !== ctx.user.id : !ctx.can("files:manage")) throw forbiddenError();
  await dropFiles(ctx, { id });
  await record(ctx.db, who(ctx), { action: "file.deleted", summary: `deleted ${f.name}`, entityType: "file", entityId: id, projectId: f.projectId });
  return null;
}

/** Deletes rows first: a leftover object costs a little storage, a leftover row is a broken link. */
export async function dropFiles(ctx: Pick<OrgContext, "db">, where: Prisma.AttachmentWhereInput) {
  const files = await ctx.db.attachment.findMany({ where, select: { id: true, storageKey: true } });
  if (!files.length) return;
  await ctx.db.attachment.deleteMany({ where: { id: { in: files.map((f) => f.id) } } });
  await storage().remove(files.map((f) => f.storageKey));
}
