import { PageHeader } from "@/components/app/bits";
import { ClientForm } from "@/components/forms/client-form";
import { requireStaff } from "@/server/context";
import { teamOptions } from "@/server/services/options";
export const metadata = { title: "Add client" };
export default async function NewClient({ params }: PageProps<"/app/[org]/clients/new">) {
  const { org } = await params, ctx = await requireStaff(org, "clients:manage");
  return <><PageHeader title="Add client" back={{ href: `/app/${org}/clients`, label: "Clients" }} /><ClientForm org={org} team={await teamOptions(ctx)} defaults={{ name: "", companyName: "", email: "", phone: "", website: "", address: "", industry: "", source: "", notes: "", status: "LEAD", ownerId: ctx.user.id }} /></>;
}
