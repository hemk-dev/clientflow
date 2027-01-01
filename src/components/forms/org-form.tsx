"use client";
import type { z } from "zod";
import { CURRENCIES } from "@/lib/labels";
import { orgSettingsSchema } from "@/lib/validation";
import { updateOrganization } from "@/server/actions/workspace";
import { AreaField, SelectField, ServerForm, Submit, TextField, useServerForm } from "./form";
export function OrgForm({ org, defaults, currencyLocked }: { org: string; defaults: z.input<typeof orgSettingsSchema>; currencyLocked: boolean }) {
  const state = useServerForm({ schema: orgSettingsSchema, defaults, action: (v) => updateOrganization(org, v), success: "Settings saved" });
  return (
    <ServerForm state={state} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="name" label="Workspace name" /><TextField name="website" label="Website" />
        <TextField name="billingEmail" label="Business email" type="email" hint="Printed on invoices." /><TextField name="taxId" label="Tax ID" placeholder="VAT, GST or EIN" />
        <AreaField name="address" label="Business address" rows={3} className="sm:col-span-2" />
      </div>
      <div className="border-t pt-5"><h3 className="mb-4 text-base font-semibold">Invoice defaults</h3><div className="grid gap-4 sm:grid-cols-2">
        {/* aria-disabled style lock: a disabled select would drop its value from the form. */}
        <SelectField name="currency" label="Currency" options={(currencyLocked ? [defaults.currency] : [...CURRENCIES]).map((c) => ({ value: c, label: c }))} hint={currencyLocked ? "Fixed once invoices exist, so reports stay comparable." : undefined} /><TextField name="invoicePrefix" label="Number prefix" hint="INV gives INV-0001." />
        <TextField name="defaultTax" label="Tax (%)" inputMode="decimal" /><TextField name="paymentTermsDays" label="Days to pay" type="number" min={0} max={365} />
        <AreaField name="invoiceFooter" label="Footer" rows={2} className="sm:col-span-2" hint="Small print at the bottom of every PDF." />
      </div></div>
      <Submit>Save settings</Submit>
    </ServerForm>
  );
}
