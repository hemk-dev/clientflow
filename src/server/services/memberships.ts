import "server-only";
import type { OrgOption } from "@/components/app/nav";
import { prisma } from "../db";

export async function myOrganizations(userId: string): Promise<OrgOption[]> {
  const rows = await prisma.organizationMember.findMany({ where: { userId, organization: { status: "ACTIVE" } }, include: { organization: { select: { slug: true, name: true } } }, orderBy: { createdAt: "asc" } });
  return rows.map((r) => ({ slug: r.organization.slug, name: r.organization.name, portal: r.role === "CLIENT" }));
}
