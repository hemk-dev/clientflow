import { PageHeader } from "@/components/app/bits";
import { ProjectForm } from "@/components/forms/project-form";
import { inputDate } from "@/lib/format";
import { requireStaff } from "@/server/context";
import { clientOptions } from "@/server/services/options";
export const metadata = { title: "New project" };
export default async function NewProject({ params, searchParams }: PageProps<"/app/[org]/projects/new">) {
  const { org } = await params, ctx = await requireStaff(org, "projects:manage"), clients = await clientOptions(ctx), asked = (await searchParams).client;
  return <><PageHeader title="New project" back={{ href: `/app/${org}/projects`, label: "Projects" }} /><ProjectForm org={org} clients={clients} currency={ctx.org.currency} defaults={{ name: "", clientId: clients.find((c) => c.value === asked)?.value ?? "", description: "", status: "PLANNING", budget: "", startDate: inputDate(new Date()), deadline: "" }} /></>;
}
