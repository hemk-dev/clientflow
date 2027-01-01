import { ReceiptText } from "lucide-react";
import Link from "next/link";
import { Empty, PageHeader, Pager, Panel, Status } from "@/components/app/bits";
import { PaymentList } from "@/components/app/payment-list";
import { date, money } from "@/lib/format";
import { currentStatus } from "@/lib/invoice-status";
import { INVOICE_STATUS } from "@/lib/labels";
import { requirePortal } from "@/server/context";
import { listInvoices } from "@/server/services/invoices";
export const metadata = { title: "Invoices" };
export default async function PortalInvoices({ params, searchParams }: PageProps<"/portal/[org]/invoices">) {
  const { org } = await params, sp = await searchParams, ctx = await requirePortal(org), base = `/portal/${org}/invoices`;
  const [list, payments] = await Promise.all([listInvoices(ctx, sp), ctx.db.payment.findMany({ where: { invoice: { clientId: ctx.clientId } }, orderBy: { paidAt: "desc" }, take: 20, include: { invoice: { select: { number: true } } } })]);
  return (
    <><PageHeader title="Invoices" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]"><div className="min-w-0"><div className="panel overflow-x-auto">{list.rows.length ? <table className="tbl rows"><thead><tr><th>Invoice</th><th>Status</th><th className="hidden sm:table-cell">Due</th><th className="num">Total</th></tr></thead><tbody>{list.rows.map((i) => <tr key={i.id}><td><Link href={`${base}/${i.id}`} className="font-semibold hover:underline">{i.number}</Link>{i.project && <span className="block text-sm text-muted-foreground">{i.project.name}</span>}</td><td><Status meta={currentStatus(i) === "SENT" ? { label: "To pay", tone: "info" } : INVOICE_STATUS[currentStatus(i)]} /></td><td className="hidden whitespace-nowrap sm:table-cell">{date(i.dueDate)}</td><td className="num font-semibold">{money(i.totalCents, i.currency)}</td></tr>)}</tbody></table> : <Empty icon={ReceiptText} title="No invoices yet">You can view, download and pay them here.</Empty>}</div><Pager base={base} sp={sp} {...list} /></div>
      <Panel title="Payment history" className="self-start"><PaymentList payments={payments.map((p) => ({ ...p, reference: p.invoice.number }))} /></Panel></div></>
  );
}
