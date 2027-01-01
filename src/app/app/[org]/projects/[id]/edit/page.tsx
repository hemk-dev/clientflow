import { PageHeader } from "@/components/app/bits";
import { ProjectForm } from "@/components/forms/project-form";
import { inputDate } from "@/lib/format";
import { requireStaff } from "@/server/context";
import { orNotFound } from "@/server/page";
import { clientOptions } from "@/server/services/options";
import { getProject } from "@/server/services/projects";
export const metadata = { title: "Edit project" };
export default async function EditProject({ params }: PageProps<"/app/[org]/projects/[id]/edit">) {
  const { org, id } = await params, ctx = await requireStaff(org, "projects:manage");
  const p = await orNotFound(getProject(ctx, id)), clients = await clientOptions(ctx);
  // An archived client still has to appear as the current choice.
  if (!clients.some((c) => c.value === p.clientId)) clients.unshift({ value: p.clientId, label: p.client.companyName ?? p.client.name });
  return <><PageHeader title={`Edit ${p.name}`} back={{ href: `/app/${org}/projects/${id}`, label: "Back to project" }} /><ProjectForm org={org} id={id} clients={clients} currency={ctx.org.currency} defaults={{ name: p.name, clientId: p.clientId, description: p.description ?? "", status: p.status, budget: (p.budgetCents / 100).toString(), startDate: inputDate(p.startDate), deadline: inputDate(p.deadline) }} /></>;
}
