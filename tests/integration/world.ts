import type { Role } from "@/generated/prisma/enums";
import { buildContext, type OrgContext } from "@/server/context";
import { prisma } from "@/server/db";
import { DEFAULT_PLANS } from "@/lib/plans";

export async function reset() {
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(", ")} CASCADE`);
  await prisma.plan.createMany({ data: DEFAULT_PLANS });
}
export async function person(ctxOrg: { id: string }, email: string, role: Role, clientId?: string): Promise<OrgContext> {
  const user = await prisma.user.create({ data: { email, name: email.split("@")[0], emailVerified: new Date() } });
  const member = await prisma.organizationMember.create({ data: { organizationId: ctxOrg.id, userId: user.id, role, clientId, hourlyCostCents: 6000 } });
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: ctxOrg.id } });
  const { passwordHash, ...rest } = user;
  return buildContext({ ...rest, hasPassword: !!passwordHash, sessionId: "test" }, org, member);
}
/** An agency with an owner, a manager, a member, two clients, a portal user and a project. */
export async function agency(slug: string, planKey = "agency") {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { key: planKey } });
  const org = await prisma.organization.create({ data: { name: slug, slug, subscription: { create: { planId: plan.id, status: "ACTIVE" } } } });
  const client = await prisma.client.create({ data: { organizationId: org.id, name: "Ada", companyName: "Ada Ltd", email: `billing@${slug}.test` } });
  const other = await prisma.client.create({ data: { organizationId: org.id, name: "Bob" } });
  const owner = await person(org, `owner@${slug}.test`, "OWNER"), manager = await person(org, `manager@${slug}.test`, "MANAGER"), member = await person(org, `member@${slug}.test`, "MEMBER"), portal = await person(org, `portal@${slug}.test`, "CLIENT", client.id);
  const project = await prisma.project.create({ data: { organizationId: org.id, clientId: client.id, name: `${slug} site`, status: "ACTIVE", budgetCents: 100_000 } });
  return { org, client, other, owner, manager, member, portal, project };
}
export type Agency = Awaited<ReturnType<typeof agency>>;
export const code = (c: string) => ({ code: c });
