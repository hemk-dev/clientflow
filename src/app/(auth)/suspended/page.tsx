import Link from "next/link";
import { ActionButton } from "@/components/forms/actions";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/server/context";
import { prisma } from "@/server/db";
import { myOrganizations } from "@/server/services/memberships";
import { logoutAction } from "./sign-out";
export const metadata = { title: "Workspace not active" };
export default async function Suspended({ searchParams }: PageProps<"/suspended">) {
  const user = await requireUser(), { org } = await searchParams;
  const m = typeof org === "string" ? await prisma.organizationMember.findFirst({ where: { userId: user.id, organization: { slug: org } }, include: { organization: true } }) : null, others = await myOrganizations(user.id);
  return <><h1 className="text-3xl font-semibold">{m ? `${m.organization.name} is not active` : "This workspace is not active"}</h1><p className="mt-3 text-muted-foreground">Access is paused for everyone in it. Nothing has been deleted.</p>{m?.organization.statusReason && <p className="mt-4 rounded-md bg-warn-bg px-3.5 py-2.5 text-warn">{m.organization.statusReason}</p>}<div className="mt-7 flex gap-3">{others.length > 0 && <Button asChild><Link href="/app">Open another workspace</Link></Button>}<ActionButton variant="outline" action={logoutAction}>Sign out</ActionButton></div></>;
}
