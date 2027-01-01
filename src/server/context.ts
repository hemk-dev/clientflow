import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { Organization, OrganizationMember } from "@/generated/prisma/client";
import { resolvePermissions, type Permission } from "@/lib/permissions";
import { auth } from "./auth";
import { prisma } from "./db";
import { AppError } from "./errors";
import { tenantDb, type TenantDb } from "./tenant-db";

const SEEN_EVERY_MS = 5 * 60_000;

/** The JWT only proves identity. The session row proves it is still allowed in. */
export const getSessionUser = cache(async () => {
  const session = await auth();
  if (!session?.sid) return null;
  const row = await prisma.userSession.findUnique({ where: { id: session.sid }, include: { user: true } });
  if (!row || row.expiresAt < new Date() || row.user.disabledAt || row.userId !== session.user?.id) return null;
  if (Date.now() - row.lastSeenAt.getTime() > SEEN_EVERY_MS) {
    const now = new Date();
    await prisma.userSession.updateMany({ where: { id: row.id }, data: { lastSeenAt: now } });
    await prisma.user.updateMany({ where: { id: row.userId }, data: { lastActiveAt: now } });
  }
  const { passwordHash, ...user } = row.user;
  return { ...user, hasPassword: !!passwordHash, sessionId: row.id };
});
export type SessionUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;

export async function loadUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AppError("UNAUTHENTICATED", "Your session has ended. Sign in again.");
  return user;
}

export type OrgContext = {
  user: SessionUser;
  org: Organization;
  member: OrganizationMember;
  permissions: Permission[];
  can: (p: Permission) => boolean;
  isClient: boolean;
  /** Scoped to this organization. */
  db: TenantDb;
};

export function buildContext(user: SessionUser, org: Organization, member: OrganizationMember): OrgContext {
  const permissions = resolvePermissions(member.role, member.grants, member.revokes);
  return { user, org, member, permissions, can: (p) => permissions.includes(p), isClient: member.role === "CLIENT", db: tenantDb(org.id) };
}

/** Non-members get NOT_FOUND, so workspace names cannot be probed. */
export const loadOrgContext = cache(async (slug: string): Promise<OrgContext> => {
  const user = await loadUser();
  const member = await prisma.organizationMember.findFirst({ where: { userId: user.id, organization: { slug } }, include: { organization: true } });
  if (!member) throw new AppError("NOT_FOUND", "That workspace could not be found.");
  const { organization, ...rest } = member;
  if (organization.status !== "ACTIVE") throw new AppError("SUSPENDED", "This workspace is not active.");
  return buildContext(user, organization, rest);
});

// ── For pages: failures become redirects instead of errors.

export async function requireUser(next = "/app") {
  return (await getSessionUser()) ?? redirect(`/login?next=${encodeURIComponent(next)}`);
}

async function pageContext(slug: string, path: string) {
  await requireUser(path);
  try { return await loadOrgContext(slug); } catch (e) {
    if (e instanceof AppError && e.code === "SUSPENDED") redirect(`/suspended?org=${encodeURIComponent(slug)}`);
    if (e instanceof AppError) notFound();
    throw e;
  }
}

/** Workspace pages. Portal users are sent to their portal. */
export async function requireStaff(slug: string, permission?: Permission) {
  const ctx = await pageContext(slug, `/app/${slug}`);
  if (ctx.isClient) redirect(`/portal/${slug}`);
  if (permission && !ctx.can(permission)) notFound();
  return ctx;
}

export type PortalContext = OrgContext & { clientId: string };
export async function requirePortal(slug: string): Promise<PortalContext> {
  const ctx = await pageContext(slug, `/portal/${slug}`);
  if (!ctx.isClient) redirect(`/app/${slug}`);
  if (!ctx.member.clientId) notFound();
  return { ...ctx, clientId: ctx.member.clientId };
}

export async function requireSuperAdmin() {
  const user = await requireUser("/admin");
  if (!user.isSuperAdmin) notFound();
  return user;
}
