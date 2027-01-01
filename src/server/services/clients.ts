import "server-only";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { CLIENT_STATUS } from "@/lib/labels";
import { oneOf, listParams, type clientSchema, type interactionSchema } from "@/lib/validation";
import { record } from "../activity";
import type { OrgContext } from "../context";
import { AppError, notFoundError } from "../errors";
import { assertRoom } from "./billing";
import { who } from "./organizations";

export const PAGE_SIZE = 20;
const SORTS = ["createdAt", "name", "companyName", "status", "updatedAt"] as const;
type Params = Record<string, string | string[] | undefined>;

export async function listClients(ctx: OrgContext, sp: Params) {
  const p = listParams(sp, SORTS, "createdAt");
  const status = oneOf(p.get("status"), CLIENT_STATUS);
  const archived = p.get("archived") === "1";
  const contains = p.q ? { contains: p.q, mode: "insensitive" as const } : undefined;
  const where: Prisma.ClientWhereInput = {
    archivedAt: archived ? { not: null } : null, status, ownerId: p.get("owner"),
    ...(contains ? { OR: [{ name: contains }, { companyName: contains }, { email: contains }, { phone: contains }] } : {}),
  };
  const [rows, total] = await Promise.all([
    ctx.db.client.findMany({
      where, orderBy: [{ [p.sort]: p.dir }, { id: "asc" }], take: PAGE_SIZE, skip: (p.page - 1) * PAGE_SIZE,
      include: { owner: { select: { name: true, email: true, image: true } }, _count: { select: { projects: { where: { archivedAt: null } } } } },
    }),
    ctx.db.client.count({ where }),
  ]);
  return { rows, total, page: p.page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), sort: p.sort, dir: p.dir, filtered: !!(p.q || status || p.get("owner") || archived) };
}

export async function getClient(ctx: OrgContext, id: string) {
  const client = await ctx.db.client.findFirst({
    where: { id },
    include: {
      owner: { select: { id: true, name: true, email: true, image: true } },
      projects: { where: { archivedAt: null }, orderBy: { createdAt: "desc" }, include: { tasks: { select: { status: true } } } },
      interactions: { orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }], take: 50, include: { author: { select: { name: true, email: true, image: true } } } },
      members: { where: { role: "CLIENT" }, include: { user: { select: { name: true, email: true, image: true, lastActiveAt: true } } } },
      invitations: { where: { status: "PENDING" }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!client) throw notFoundError("That client");
  return client;
}

async function checkOwner(ctx: OrgContext, ownerId: string | null) {
  if (ownerId && !(await ctx.db.organizationMember.findFirst({ where: { userId: ownerId, role: { not: "CLIENT" } } }))) throw new AppError("INVALID", "Choose an owner from your team.", { ownerId: "Choose someone from your team" });
}

export async function createClient(ctx: OrgContext, input: z.output<typeof clientSchema>) {
  await assertRoom(ctx, "clients");
  await checkOwner(ctx, input.ownerId);
  return ctx.db.$transaction(async (tx) => {
    const c = await tx.client.create({ data: { ...input, organizationId: ctx.org.id } });
    await record(tx, who(ctx), { action: "client.created", summary: `added ${c.companyName ?? c.name}`, entityType: "client", entityId: c.id, clientId: c.id });
    return { id: c.id };
  });
}

export async function updateClient(ctx: OrgContext, { id, values }: { id: string; values: z.output<typeof clientSchema> }) {
  const before = await ctx.db.client.findFirst({ where: { id } });
  if (!before) throw notFoundError("That client");
  await checkOwner(ctx, values.ownerId);
  await ctx.db.$transaction(async (tx) => {
    await tx.client.update({ where: { id }, data: values });
    const moved = before.status !== values.status;
    await record(tx, who(ctx), {
      action: moved ? "client.status_changed" : "client.updated", entityType: "client", entityId: id, clientId: id,
      summary: moved ? `moved ${values.companyName ?? values.name} from ${CLIENT_STATUS[before.status].label.toLowerCase()} to ${CLIENT_STATUS[values.status].label.toLowerCase()}` : `updated ${values.companyName ?? values.name}'s details`,
    });
  });
  return { id };
}

export async function setClientArchived(ctx: OrgContext, { id, archived }: { id: string; archived: boolean }) {
  const c = await ctx.db.client.findFirst({ where: { id } });
  if (!c) throw notFoundError("That client");
  if (!archived && c.archivedAt) await assertRoom(ctx, "clients");
  await ctx.db.client.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
  await record(ctx.db, who(ctx), { action: archived ? "client.archived" : "client.restored", summary: `${archived ? "archived" : "restored"} ${c.companyName ?? c.name}`, entityType: "client", entityId: id, clientId: id });
  return null;
}

/** Permanent. Blocked while projects or invoices exist, because those are business records. */
export async function deleteClient(ctx: OrgContext, { id }: { id: string }) {
  const c = await ctx.db.client.findFirst({ where: { id }, include: { _count: { select: { projects: true, invoices: true } } } });
  if (!c) throw notFoundError("That client");
  if (c._count.projects || c._count.invoices) throw new AppError("CONFLICT", "This client has projects or invoices, so it cannot be deleted. Archive it instead.");
  await ctx.db.$transaction(async (tx) => {
    await tx.client.delete({ where: { id } });
    await record(tx, who(ctx), { action: "client.deleted", summary: `deleted ${c.companyName ?? c.name}`, entityType: "client", entityId: id });
  });
  return null;
}

export async function addInteraction(ctx: OrgContext, input: z.output<typeof interactionSchema>) {
  const c = await ctx.db.client.findFirst({ where: { id: input.clientId } });
  if (!c) throw notFoundError("That client");
  await ctx.db.clientInteraction.create({ data: { ...input, organizationId: ctx.org.id, authorId: ctx.user.id } });
  await ctx.db.client.update({ where: { id: c.id }, data: { updatedAt: new Date() } });
  return null;
}
export async function deleteInteraction(ctx: OrgContext, { id }: { id: string }) {
  const { count } = await ctx.db.clientInteraction.deleteMany({ where: { id } });
  if (!count) throw notFoundError("That entry");
  return null;
}
