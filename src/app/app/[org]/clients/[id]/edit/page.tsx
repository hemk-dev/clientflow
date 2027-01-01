import { PageHeader } from "@/components/app/bits";
import { ClientForm } from "@/components/forms/client-form";
import { requireStaff } from "@/server/context";
import { orNotFound } from "@/server/page";
import { getClient } from "@/server/services/clients";
import { teamOptions } from "@/server/services/options";
export const metadata = { title: "Edit client" };
export default async function EditClient({ params }: PageProps<"/app/[org]/clients/[id]/edit">) {
  const { org, id } = await params, ctx = await requireStaff(org, "clients:manage");
  const c = await orNotFound(getClient(ctx, id));
  const s = (v: string | null) => v ?? "";
  return <><PageHeader title={`Edit ${c.companyName ?? c.name}`} back={{ href: `/app/${org}/clients/${id}`, label: "Back to client" }} /><ClientForm org={org} id={id} team={await teamOptions(ctx)} defaults={{ name: c.name, companyName: s(c.companyName), email: s(c.email), phone: s(c.phone), website: s(c.website), address: s(c.address), industry: s(c.industry), source: s(c.source), notes: s(c.notes), status: c.status, ownerId: s(c.ownerId) }} /></>;
}
