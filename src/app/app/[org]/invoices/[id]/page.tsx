import { Ban, Download, Pencil, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { ActivityList } from "@/components/app/activity-list";
import { Facts, PageHeader, Panel, Status } from "@/components/app/bits";
import { InvoiceSheet } from "@/components/app/invoice-sheet";
import { PaymentList } from "@/components/app/payment-list";
import { ConfirmButton } from "@/components/forms/actions";
import { RecordPayment } from "@/components/forms/payment-form";
import { Button } from "@/components/ui/button";
import { ago, money } from "@/lib/format";
import { currentStatus, isOpen } from "@/lib/invoice-status";
import { INVOICE_STATUS } from "@/lib/labels";
import { deleteInvoice, sendInvoice, voidInvoice } from "@/server/actions/workspace";
import { requireStaff } from "@/server/context";
import { orNotFound } from "@/server/page";
import { getInvoice } from "@/server/services/invoices";
import { canPayOnline } from "@/server/services/stripe-billing";

export const metadata = { title: "Invoice" };
export default async function InvoicePage({ params }: PageProps<"/app/[org]/invoices/[id]">) {
  const { org, id } = await params, ctx = await requireStaff(org, "invoices:read"), i = await orNotFound(getInvoice(ctx, id));
  const history = await ctx.db.activityLog.findMany({ where: { entityType: "invoice", entityId: id }, orderBy: { createdAt: "desc" }, take: 30, include: { actor: { select: { name: true, email: true, image: true } } } });
  const base = `/app/${org}`, manage = ctx.can("invoices:manage"), status = currentStatus(i), open = isOpen(status), due = i.totalCents - i.paidCents, who = i.client.companyName ?? i.client.name, draft = i.status === "DRAFT";
  return (
    <>
      <PageHeader back={{ href: `${base}/invoices`, label: "Invoices" }} title={i.number} meta={<Status meta={INVOICE_STATUS[status]} />} description={<Link href={`${base}/clients/${i.clientId}`} className="hover:underline">{who}</Link>}>
        <Button asChild variant="outline"><a href={`/api/orgs/${org}/invoices/${id}/pdf`} download><Download />PDF</a></Button>
        {manage && draft && <Button asChild variant="outline"><Link href={`${base}/invoices/${id}/edit`}><Pencil />Edit</Link></Button>}
        {manage && open && <RecordPayment org={org} invoiceId={id} due={due} currency={i.currency} />}
        {manage && (draft || open) && <ConfirmButton safe action={sendInvoice.bind(null, org, { id })} success={draft ? "Invoice sent" : "Reminder sent"} title={draft ? `Send ${i.number} to ${who}?` : `Remind ${who}?`} description={draft ? `They get an email with a link to view and pay ${money(due, i.currency)}. A sent invoice can no longer be edited.` : `They get an email that ${money(due, i.currency)} is still due.`} confirm={draft ? "Send invoice" : "Send reminder"} variant={draft ? "default" : "outline"}><Send />{draft ? "Send invoice" : "Send reminder"}</ConfirmButton>}
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <InvoiceSheet org={ctx.org} invoice={i} />
        <div className="min-w-0 space-y-6">
          <Panel title="Payments">{open && <p className="mb-4 border-b pb-4"><span className="block text-sm text-muted-foreground">Still due</span><span className="font-display text-2xl font-semibold">{money(due, i.currency)}</span></p>}<PaymentList payments={i.payments} />
            {open && !canPayOnline(ctx.org) && <p className="mt-4 border-t pt-4 text-sm text-muted-foreground">Online payment is off. {ctx.can("org:manage") ? <Link href={`${base}/settings`} className="link">Connect Stripe</Link> : "An admin can connect Stripe in settings"} to let clients pay by card.</p>}</Panel>
          <Panel title="Details"><Facts items={[["Project", i.project && <Link key="p" className="link" href={`${base}/projects/${i.project.id}`}>{i.project.name}</Link>], ["Sent", i.sentAt ? ago(i.sentAt) : "Not yet"], ["Reminders", i.reminderCount ? `${i.reminderCount} sent, last ${ago(i.lastReminderAt!)}` : "None sent"]]} /></Panel>
          <Panel title="History"><ActivityList items={history} /></Panel>
          {manage && draft && <ConfirmButton variant="ghost" size="sm" className="text-destructive" action={deleteInvoice.bind(null, org, { id })} success="Draft deleted" to={`${base}/invoices`} title="Delete this draft?" description="The invoice number will not be used again." confirm="Delete draft"><Trash2 />Delete draft</ConfirmButton>}
          {manage && open && i.paidCents === 0 && <ConfirmButton variant="ghost" size="sm" className="text-destructive" action={voidInvoice.bind(null, org, { id })} success="Invoice voided" title={`Void ${i.number}?`} description="The client can no longer pay it. It stays in your records, marked void." confirm="Void invoice"><Ban />Void invoice</ConfirmButton>}
        </div>
      </div>
    </>
  );
}
