import { CreateOrgForm } from "@/components/forms/auth-forms";
import { requireUser } from "@/server/context";
export const metadata = { title: "Create a workspace" };
export default async function Onboarding() {
  await requireUser("/onboarding");
  return <><h1 className="text-3xl font-semibold">Name your workspace</h1><p className="mt-2 mb-7 text-muted-foreground">A workspace holds your clients, projects, files and invoices. Nobody outside it can see them.</p><CreateOrgForm /></>;
}
