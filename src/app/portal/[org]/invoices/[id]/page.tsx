import { Download } from "lucide-react";
import { PageHeader, Panel } from "@/components/app/bits";
import { InvoiceSheet } from "@/components/app/invoice-sheet";
import { PaymentList } from "@/components/app/payment-list";
import { ActionButton } from "@/components/forms/actions";
import { Button } from "@/components/ui/button";
import { date, money } from "@/lib/format";
import { currentStatus, isOpen } from "@/lib/invoice-status";
import { payInvoice } from "@/server/actions/workspace";
import { requirePortal } from "@/server/context";
import { orNotFound } from "@/server/page";
import { getInvoice } from "@/server/services/invoices";
import { canPayOnline } from "@/server/services/stripe-billing";
export const metadata = { title: "Invoice" };
export default async function PortalInvoice({ params, searchParams }: PageProps<"/portal/[org]/invoices/[id]">) {
  const { org, id } = await params, ctx = await requirePortal(org), i = await orNotFound(getInvoice(ctx, id)), justPaid = (await searchParams).paid === "1";
  const open = isOpen(currentStatus(i)), due = i.totalCents - i.paidCents, online = canPayOnline(ctx.org);
  return (
    <><PageHeader back={{ href: `/portal/${org}/invoices`, label: "Invoices" }} title={`Invoice ${i.number}`}><Button asChild variant="outline"><a href={`/api/orgs/${org}/invoices/${id}/pdf`} download><Download />Download PDF</a></Button></PageHeader>
      {justPaid && <p role="status" className="mb-6 rounded-md bg-good-bg px-4 py-3 text-good">{i.status === "PAID" ? "Thank you. Your payment is confirmed." : "Thank you. Your payment is being confirmed, which usually takes less than a minute."}</p>}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]"><InvoiceSheet org={ctx.org} invoice={i} />
        <div className="space-y-6">{open && !justPaid && <Panel title="Pay this invoice"><p className="font-display text-3xl font-semibold tracking-tight">{money(due, i.currency)}</p><p className="mt-1 text-muted-foreground">Due {date(i.dueDate)}</p>{online ? <><ActionButton className="mt-5 w-full" size="lg" action={payInvoice.bind(null, org, { id })}>Pay now</ActionButton><p className="mt-3 text-sm text-muted-foreground">You pay {ctx.org.name} on a secure Stripe page.</p></> : <p className="mt-4 border-t pt-4">{i.notes ? "Use the payment details in the notes on the invoice." : ctx.org.billingEmail ? <>Ask <a className="link" href={`mailto:${ctx.org.billingEmail}`}>{ctx.org.billingEmail}</a> how to pay.</> : `Ask ${ctx.org.name} how to pay.`}</p>}</Panel>}<Panel title="Payments"><PaymentList payments={i.payments} /></Panel></div></div></>
  );
}
