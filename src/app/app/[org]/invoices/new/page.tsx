import { PageHeader } from "@/components/app/bits";
import { blankLine } from "@/lib/invoice-defaults";
import { InvoiceForm } from "@/components/forms/invoice-form";
import { addDays, inputDate, todayUtc } from "@/lib/format";
import { requireStaff } from "@/server/context";
import { clientOptions, projectOptions } from "@/server/services/options";
export const metadata = { title: "New invoice" };
export default async function NewInvoice({ params, searchParams }: PageProps<"/app/[org]/invoices/new">) {
  const { org } = await params, sp = await searchParams, ctx = await requireStaff(org, "invoices:manage");
  const [clients, projects] = await Promise.all([clientOptions(ctx), projectOptions(ctx)]);
  const clientId = clients.find((c) => c.value === sp.client)?.value ?? "", projectId = projects.find((p) => p.value === sp.project && p.clientId === clientId)?.value ?? "";
  return <><PageHeader title="New invoice" back={{ href: `/app/${org}/invoices`, label: "Invoices" }} /><InvoiceForm org={org} clients={clients} projects={projects} currency={ctx.org.currency} defaults={{ clientId, projectId, issueDate: inputDate(todayUtc()), dueDate: inputDate(addDays(todayUtc(), ctx.org.paymentTermsDays)), notes: "", discountType: "PERCENT", discountValue: "", tax: ctx.org.defaultTaxBps ? String(ctx.org.defaultTaxBps / 100) : "", items: [blankLine] }} /></>;
}
