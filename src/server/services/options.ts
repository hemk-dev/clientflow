import "server-only";
import type { OrgContext } from "../context";
import { projectScope } from "./access";

/** Choices for form menus, limited to what the caller may see. */
export async function teamOptions(ctx: OrgContext) {
  const rows = await ctx.db.organizationMember.findMany({ where: { role: { not: "CLIENT" } }, include: { user: { select: { name: true, email: true } } }, orderBy: { createdAt: "asc" } });
  return rows.map((m) => ({ value: m.userId, label: m.user.name ?? m.user.email }));
}
export async function clientOptions(ctx: OrgContext) {
  const rows = await ctx.db.client.findMany({ where: { archivedAt: null }, select: { id: true, name: true, companyName: true }, orderBy: { name: "asc" }, take: 1000 });
  return rows.map((c) => ({ value: c.id, label: c.companyName ?? c.name })).sort((a, b) => a.label.localeCompare(b.label));
}
export async function projectOptions(ctx: OrgContext) {
  const rows = await ctx.db.project.findMany({ where: { AND: [projectScope(ctx), { archivedAt: null }] }, select: { id: true, name: true, clientId: true, milestones: { select: { id: true, title: true }, orderBy: { position: "asc" } } }, orderBy: { name: "asc" }, take: 1000 });
  return rows.map((p) => ({ value: p.id, label: p.name, clientId: p.clientId, milestones: p.milestones.map((m) => ({ value: m.id, label: m.title })) }));
}
export type ProjectOption = Awaited<ReturnType<typeof projectOptions>>[number];
export type Option = { value: string; label: string };
