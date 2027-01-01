import { redirect } from "next/navigation";
import { requireUser } from "@/server/context";
import { myOrganizations } from "@/server/services/memberships";

export default async function AppIndex() {
  const user = await requireUser();
  const [first] = await myOrganizations(user.id);
  redirect(first ? `/${first.portal ? "portal" : "app"}/${first.slug}` : user.isSuperAdmin ? "/admin" : "/onboarding");
}
