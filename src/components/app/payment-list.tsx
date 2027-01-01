import type { Payment } from "@/generated/prisma/client";
import { date, money } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/labels";
export function PaymentList({ payments }: { payments: Payment[] }) {
  if (!payments.length) return <p className="text-muted-foreground">No payments yet.</p>;
  return <ul className="space-y-3.5">{payments.map((p) => <li key={p.id} className="flex items-baseline justify-between gap-3"><span className="min-w-0"><span className="block font-medium">{p.method === "STRIPE" ? "Paid online" : PAYMENT_METHODS[p.method]}</span><span className="block truncate text-sm text-muted-foreground">{[date(p.paidAt), p.reference].filter(Boolean).join(" · ")}</span></span><span className="text-right tabular-nums"><span className="font-semibold">{money(p.amountCents, p.currency)}</span>{p.refundedCents > 0 && <span className="block text-sm text-bad">{money(p.refundedCents, p.currency)} refunded</span>}</span></li>)}</ul>;
}
