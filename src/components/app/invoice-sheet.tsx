import { date, money } from "@/lib/format";
import { currentStatus } from "@/lib/invoice-status";
import { INVOICE_STATUS } from "@/lib/labels";
import type { Organization } from "@/generated/prisma/client";
import type { FullInvoice } from "@/server/services/invoices";
import { Status } from "./bits";

/** The invoice as the client sees it. Shared by the workspace and the portal. */
export function InvoiceSheet({ org, invoice: i }: { org: Organization; invoice: FullInvoice }) {
  const cash = (c: number) => money(c, i.currency);
  const sums: [string, string][] = [["Subtotal", cash(i.subtotalCents)]];
  if (i.discountCents) sums.push([i.discountType === "PERCENT" ? `Discount (${i.discountValue / 100}%)` : "Discount", `-${cash(i.discountCents)}`]);
  if (i.taxBps) sums.push([`Tax (${i.taxBps / 100}%)`, cash(i.taxCents)]);
  return (
    <article className="panel p-5 sm:p-9">
      <header className="flex flex-wrap justify-between gap-6"><div><p className="font-display text-lg font-semibold">{org.name}</p><p className="text-sm whitespace-pre-line text-muted-foreground">{[org.address, org.billingEmail, org.taxId && `Tax ID: ${org.taxId}`].filter(Boolean).join("\n")}</p></div><div className="sm:text-right"><p className="font-display text-xl font-semibold">{i.number}</p><Status meta={INVOICE_STATUS[currentStatus(i)]} className="mt-1" /></div></header>
      <div className="mt-8 grid gap-6 border-y py-6 sm:grid-cols-[1fr_auto_auto] sm:gap-12">
        <div><p className="text-sm text-muted-foreground">Billed to</p><p className="font-semibold">{i.client.companyName ?? i.client.name}</p><p className="text-sm whitespace-pre-line text-muted-foreground">{[i.client.companyName && i.client.name, i.client.address, i.client.email].filter(Boolean).join("\n")}</p></div>
        <div><p className="text-sm text-muted-foreground">Issued</p><p>{date(i.issueDate)}</p></div><div><p className="text-sm text-muted-foreground">Due</p><p className="font-semibold">{date(i.dueDate)}</p></div>
      </div>
      <div className="-mx-4 overflow-x-auto sm:mx-0"><table className="tbl mt-2"><thead><tr><th>Service</th><th className="num">Qty</th><th className="num hidden sm:table-cell">Price</th><th className="num">Amount</th></tr></thead><tbody>{i.items.map((l) => <tr key={l.id}><td><span className="font-medium">{l.name}</span>{l.description && <span className="block text-sm text-muted-foreground">{l.description}</span>}</td><td className="num">{l.quantity}</td><td className="num hidden sm:table-cell">{cash(l.unitPriceCents)}</td><td className="num">{cash(l.amountCents)}</td></tr>)}</tbody></table></div>
      <dl className="mt-5 ml-auto max-w-72 space-y-1.5 tabular-nums">
        {sums.map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}
        <div className="flex justify-between border-t pt-2.5 text-lg font-semibold"><dt>Total</dt><dd>{cash(i.totalCents)}</dd></div>
        {i.paidCents > 0 && <><div className="flex justify-between"><dt className="text-muted-foreground">Paid</dt><dd>-{cash(i.paidCents)}</dd></div><div className="flex justify-between font-semibold"><dt>Amount due</dt><dd>{cash(Math.max(0, i.totalCents - i.paidCents))}</dd></div></>}
      </dl>
      {i.notes && <div className="mt-8 border-t pt-5"><p className="text-sm text-muted-foreground">Notes</p><p className="mt-1 whitespace-pre-wrap">{i.notes}</p></div>}
    </article>
  );
}
