"use client";
import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFieldArray, useWatch } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/format";
import { blankLine } from "@/lib/invoice-defaults";
import { invoiceTotals } from "@/lib/invoice-math";
import { invoiceSchema } from "@/lib/validation";
import { createInvoice, updateInvoice } from "@/server/actions/workspace";
import type { Option } from "@/server/services/options";
import { AreaField, SelectField, ServerForm, Submit, TextField, useServerForm } from "./form";

type Values = z.input<typeof invoiceSchema>;
const num = (v: unknown) => { const n = Number(String(v ?? "").replace(/,/g, "")); return Number.isFinite(n) && n > 0 ? n : 0; };

export function InvoiceForm({ org, id, defaults, clients, projects, currency }: { org: string; id?: string; defaults: Values; clients: Option[]; projects: (Option & { clientId: string })[]; currency: string }) {
  const router = useRouter();
  const state = useServerForm({ schema: invoiceSchema, defaults, action: (v) => (id ? updateInvoice(org, { id, values: v }) : createInvoice(org, v)), success: id ? "Draft saved" : "Draft created", onDone: (d) => router.push(`/app/${org}/invoices/${d.id}`) });
  const { control } = state.form, lines = useFieldArray({ control, name: "items" }), v = useWatch({ control }) as Values;
  const parsed = (v.items ?? []).map((l) => ({ quantity: num(l?.quantity), unitPriceCents: Math.round(num(l?.unitPrice) * 100) }));
  const t = invoiceTotals(parsed, { discountType: v.discountType, discountValue: Math.round(num(v.discountValue) * 100), taxBps: Math.round(num(v.tax) * 100) });
  const itemsError = (state.form.formState.errors.items as { message?: string; root?: { message?: string } } | undefined);
  const cash = (c: number) => money(c, currency);
  return (
    <ServerForm state={state} className="max-w-5xl space-y-6">
      <div className="panel grid gap-4 p-5 sm:grid-cols-2 sm:p-7">
        <SelectField name="clientId" label="Client" options={[{ value: "", label: "Choose a client" }, ...clients]} />
        <SelectField name="projectId" label="Project" options={[{ value: "", label: "None" }, ...projects.filter((p) => p.clientId === v.clientId)]} />
        <TextField name="issueDate" label="Issue date" type="date" /><TextField name="dueDate" label="Due date" type="date" />
      </div>
      <section className="panel">
        <h2 className="border-b px-5 py-4 text-base font-semibold sm:px-7">Services</h2>
        <ol className="divide-y">{lines.fields.map((f, i) => (
          <li key={f.id} className="grid grid-cols-2 gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_6rem_9rem_7rem_2rem] sm:px-7">
            <div className="col-span-2 space-y-2 sm:col-span-1"><TextField name={`items.${i}.name`} label={`Service ${i + 1}`} hideLabel placeholder="Service" /><TextField name={`items.${i}.description`} label={`Description for service ${i + 1}`} hideLabel placeholder="Description (optional)" /></div>
            <TextField name={`items.${i}.quantity`} label={`Quantity for service ${i + 1}`} hideLabel inputMode="decimal" placeholder="Qty" /><TextField name={`items.${i}.unitPrice`} label={`Price for service ${i + 1}`} hideLabel inputMode="decimal" placeholder={`Price (${currency})`} />
            <p className="self-start pt-2.5 font-semibold tabular-nums sm:text-right">{cash(Math.round(parsed[i]?.quantity * 100 * (parsed[i]?.unitPriceCents ?? 0) / 100) || 0)}</p>
            <Button type="button" variant="ghost" size="icon-sm" className="mt-0.5 justify-self-end" aria-label={`Remove service ${i + 1}`} disabled={lines.fields.length === 1} onClick={() => lines.remove(i)}><Trash2 /></Button>
          </li>
        ))}</ol>
        {(itemsError?.message || itemsError?.root?.message) && <p role="alert" className="px-5 pb-3 text-sm text-bad sm:px-7">{itemsError.message ?? itemsError.root?.message}</p>}
        <div className="border-t px-5 py-4 sm:px-7"><Button type="button" variant="outline" size="sm" onClick={() => lines.append(blankLine)}><Plus />Add a line</Button></div>
      </section>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="panel p-5 sm:p-7"><AreaField name="notes" label="Notes for the client" hint="Payment details, a thank you, or anything else they need." /></div>
        <div className="panel space-y-4 p-5 sm:p-7">
          <div className="grid grid-cols-[1fr_6.5rem] gap-3"><TextField name="discountValue" label="Discount" inputMode="decimal" placeholder="0" /><SelectField name="discountType" label="Type" options={[{ value: "PERCENT", label: "%" }, { value: "FIXED", label: currency }]} /></div>
          <TextField name="tax" label="Tax (%)" inputMode="decimal" placeholder="0" />
          <dl className="space-y-2 border-t pt-4 tabular-nums">
            {([["Subtotal", cash(t.subtotalCents)], ["Discount", t.discountCents ? `-${cash(t.discountCents)}` : cash(0)], ["Tax", cash(t.taxCents)]] as const).map(([k, x]) => <div key={k} className="flex justify-between"><dt className="text-muted-foreground">{k}</dt><dd>{x}</dd></div>)}
            <div className="flex items-baseline justify-between border-t pt-3"><dt className="font-semibold">Total</dt><dd className="font-display text-2xl font-semibold" aria-live="polite">{cash(t.totalCents)}</dd></div>
          </dl>
        </div>
      </div>
      <div className="flex gap-2"><Submit>{id ? "Save draft" : "Create draft"}</Submit><Button asChild variant="ghost"><Link href={id ? `/app/${org}/invoices/${id}` : `/app/${org}/invoices`}>Cancel</Link></Button></div>
    </ServerForm>
  );
}
