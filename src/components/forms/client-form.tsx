"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { options } from "@/lib/form-options";
import { CLIENT_STATUS } from "@/lib/labels";
import { clientSchema } from "@/lib/validation";
import { createClient, updateClient } from "@/server/actions/workspace";
import type { Option } from "@/server/services/options";
import { AreaField, SelectField, ServerForm, Submit, TextField, useServerForm } from "./form";

export function ClientForm({ org, id, defaults, team }: { org: string; id?: string; defaults: z.input<typeof clientSchema>; team: Option[] }) {
  const router = useRouter();
  const state = useServerForm({ schema: clientSchema, defaults, action: (v) => (id ? updateClient(org, { id, values: v }) : createClient(org, v)), success: id ? "Changes saved" : "Client added", onDone: (d) => router.push(`/app/${org}/clients/${d.id}`) });
  return (
    <ServerForm state={state} className="panel max-w-3xl space-y-6 p-5 sm:p-7">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="name" label="Contact name" autoComplete="off" autoFocus={!id} />
        <TextField name="companyName" label="Company" autoComplete="off" />
        <TextField name="email" label="Email" type="email" autoComplete="off" hint="Invoices are sent here." />
        <TextField name="phone" label="Phone" type="tel" autoComplete="off" />
        <SelectField name="status" label="Status" options={options(CLIENT_STATUS)} />
        <SelectField name="ownerId" label="Account owner" options={[{ value: "", label: "Nobody" }, ...team]} />
        <TextField name="website" label="Website" autoComplete="off" />
        <TextField name="industry" label="Industry" />
        <TextField name="source" label="How they found you" className="sm:col-span-2" placeholder="Referral, LinkedIn, website" />
        <AreaField name="address" label="Address" rows={2} className="sm:col-span-2" hint="Printed on invoices." />
        <AreaField name="notes" label="Notes" className="sm:col-span-2" hint="Only your team can see these." />
      </div>
      <div className="flex gap-2"><Submit>{id ? "Save changes" : "Add client"}</Submit><Button asChild variant="ghost"><Link href={id ? `/app/${org}/clients/${id}` : `/app/${org}/clients`}>Cancel</Link></Button></div>
    </ServerForm>
  );
}
