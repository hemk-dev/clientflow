export type LineInput = { quantity: number; unitPriceCents: number };
export type DiscountInput = { discountType: "PERCENT" | "FIXED"; discountValue: number; taxBps: number };

/** Quantities have two decimals, so work in hundredths to stay in integers. */
export const lineAmount = (l: LineInput) => Math.round((Math.round(l.quantity * 100) * l.unitPriceCents) / 100);

/** Discount applies before tax, and can never exceed the subtotal. */
export function invoiceTotals(lines: LineInput[], d: DiscountInput) {
  const subtotalCents = lines.reduce((sum, l) => sum + lineAmount(l), 0);
  const raw = d.discountType === "PERCENT" ? Math.round((subtotalCents * d.discountValue) / 10_000) : d.discountValue;
  const discountCents = Math.min(Math.max(raw, 0), subtotalCents);
  const taxCents = Math.round(((subtotalCents - discountCents) * d.taxBps) / 10_000);
  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}
