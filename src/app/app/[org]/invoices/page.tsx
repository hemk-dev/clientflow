import { Plus, ReceiptText } from "lucide-react";
import Link from "next/link";
import { Empty, Figure, Figures, PageHeader, Pager, SortTh, Status } from "@/components/app/bits";
import { Filters } from "@/components/app/filters";
import { Button } from "@/components/ui/button";
import { options } from "@/lib/form-options";
import { date, money } from "@/lib/format";
import { currentStatus } from "@/lib/invoice-status";
import { INVOICE_STATUS } from "@/lib/labels";
import { requireStaff } from "@/server/context";
import { monthlyFinance, outstanding } from "@/server/services/analytics";
import { listInvoices } from "@/server/services/invoices";
import { clientOptions } from "@/server/services/options";

export const metadata = { title: "Invoices" };
export default async function InvoicesPage({ params, searchParams }: PageProps<"/app/[org]/invoices">) {
  const { org } = await params, sp = await searchParams, ctx = await requireStaff(org, "invoices:read"), now = new Date();
  const [list, owed, months, drafts, clients] = await Promise.all([listInvoices(ctx, sp), outstanding(ctx), monthlyFinance(ctx, new Date(Date.UTC(now.getUTCFullYear(), 0, 1)), 12), ctx.db.invoice.count({ where: { status: "DRAFT" } }), clientOptions(ctx)]);
  const base = `/app/${org}/invoices`, cur = ctx.org.currency, th = { base, sp, sort: list.sort, dir: list.dir };
  const add = ctx.can("invoices:manage") && <Button asChild><Link href={`${base}/new`}><Plus />New invoice</Link></Button>;
  return (
    <>
      <PageHeader title="Invoices">{add}</PageHeader>
      <Figures>
        <Figure label="Outstanding" value={money(owed.openCents, cur, { compact: true })} note={`${owed.openCount} open`} href={`${base}?status=SENT`} />
        <Figure label="Overdue" value={money(owed.overdueCents, cur, { compact: true })} note={`${owed.overdueCount} overdue`} alert={owed.overdueCount > 0} href={`${base}?status=OVERDUE`} />
        <Figure label={`Received in ${now.getUTCFullYear()}`} value={money(months.reduce((a, m) => a + m.received, 0), cur, { compact: true })} note="After refunds" />
        <Figure label="Drafts" value={drafts} note="Not sent yet" href={`${base}?status=DRAFT`} />
      </Figures>
      <Filters search="Search by number or client" filters={[{ name: "status", label: "Any status", options: options(INVOICE_STATUS) }, { name: "client", label: "Any client", options: clients }]} />
      <div className="panel overflow-x-auto">{list.rows.length ? (
        <table className="tbl rows"><thead><tr><SortTh {...th} column="number">Invoice</SortTh><th>Status</th><SortTh {...th} column="issueDate" className="hidden md:table-cell">Issued</SortTh><SortTh {...th} column="dueDate" className="hidden sm:table-cell">Due</SortTh><SortTh {...th} column="totalCents" className="num">Total</SortTh></tr></thead>
          <tbody>{list.rows.map((i) => <tr key={i.id}><td className="max-w-64"><Link href={`${base}/${i.id}`} className="font-semibold hover:underline">{i.number}</Link><span className="block truncate text-sm text-muted-foreground">{i.client.companyName ?? i.client.name}</span></td><td><Status meta={INVOICE_STATUS[currentStatus(i)]} /></td><td className="hidden whitespace-nowrap md:table-cell">{date(i.issueDate)}</td><td className="hidden whitespace-nowrap sm:table-cell">{date(i.dueDate)}</td><td className="num whitespace-nowrap"><span className="font-semibold">{money(i.totalCents, i.currency)}</span>{i.paidCents > 0 && i.paidCents < i.totalCents && <span className="block text-sm text-muted-foreground">{money(i.paidCents, i.currency)} paid</span>}</td></tr>)}</tbody></table>
      ) : <Empty icon={ReceiptText} title={list.total === 0 && !sp.q && !sp.status && !sp.client ? "No invoices yet" : "No invoices match"} action={!sp.q && !sp.status && !sp.client && add}>Totals, tax and discounts are worked out for you, and the client can pay from their portal.</Empty>}</div>
      <Pager base={base} sp={sp} {...list} />
    </>
  );
}
