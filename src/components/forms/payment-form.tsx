"use client";
import { Banknote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { options } from "@/lib/form-options";
import { inputDate } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/labels";
import { paymentSchema } from "@/lib/validation";
import { recordPayment } from "@/server/actions/workspace";
import { FormDialog } from "./actions";
import { SelectField, ServerForm, Submit, TextField, useServerForm } from "./form";

type P = { org: string; invoiceId: string; due: number; currency: string };
function Form({ org, invoiceId, due, currency, close }: P & { close: () => void }) {
  const state = useServerForm({ schema: paymentSchema, defaults: { invoiceId, amount: (due / 100).toFixed(2), method: "BANK_TRANSFER", reference: "", paidAt: inputDate(new Date()) }, action: (v) => recordPayment(org, v), success: "Payment recorded", onDone: close });
  return <ServerForm state={state}><div className="grid gap-4 sm:grid-cols-2"><TextField name="amount" label={`Amount (${currency})`} inputMode="decimal" /><TextField name="paidAt" label="Received on" type="date" /><SelectField name="method" label="Method" options={options(PAYMENT_METHODS)} /><TextField name="reference" label="Reference" placeholder="Optional" /></div><Submit>Record payment</Submit></ServerForm>;
}
export function RecordPayment(p: P) { return <FormDialog title="Record a payment" description="For money that reached you outside ClientFlow." trigger={<Button variant="outline"><Banknote />Record payment</Button>}>{(close) => <Form {...p} close={close} />}</FormDialog>; }
