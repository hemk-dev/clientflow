import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app/bits";
import { InvoiceForm } from "@/components/forms/invoice-form";
import { inputDate } from "@/lib/format";
import { requireStaff } from "@/server/context";
import { orNotFound } from "@/server/page";
import { getInvoice } from "@/server/services/invoices";
import { clientOptions, projectOptions } from "@/server/services/options";
export const metadata = { title: "Edit invoice" };
export default async function EditInvoice({ params }: PageProps<"/app/[org]/invoices/[id]/edit">) {
  const { org, id } = await params, ctx = await requireStaff(org, "invoices:manage"), i = await orNotFound(getInvoice(ctx, id));
  if (i.status !== "DRAFT") redirect(`/app/${org}/invoices/${id}`);
  const [clients, projects] = await Promise.all([clientOptions(ctx), projectOptions(ctx)]), dec = (c: number) => (c ? String(c / 100) : "");
  return <><PageHeader title={`Edit ${i.number}`} back={{ href: `/app/${org}/invoices/${id}`, label: "Back to invoice" }} /><InvoiceForm org={org} id={id} clients={clients} projects={projects} currency={i.currency} defaults={{ clientId: i.clientId, projectId: i.projectId ?? "", issueDate: inputDate(i.issueDate), dueDate: inputDate(i.dueDate), notes: i.notes ?? "", discountType: i.discountType, discountValue: dec(i.discountValue), tax: dec(i.taxBps), items: i.items.map((l) => ({ name: l.name, description: l.description ?? "", quantity: String(l.quantity), unitPrice: dec(l.unitPriceCents) })) }} /></>;
}
