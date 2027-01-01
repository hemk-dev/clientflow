"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { options } from "@/lib/form-options";
import { PROJECT_STATUS } from "@/lib/labels";
import { projectSchema } from "@/lib/validation";
import { createProject, updateProject } from "@/server/actions/workspace";
import type { Option } from "@/server/services/options";
import { AreaField, SelectField, ServerForm, Submit, TextField, useServerForm } from "./form";

export function ProjectForm({ org, id, defaults, clients, currency }: { org: string; id?: string; defaults: z.input<typeof projectSchema>; clients: Option[]; currency: string }) {
  const router = useRouter();
  const state = useServerForm({ schema: projectSchema, defaults, action: (v) => (id ? updateProject(org, { id, values: v }) : createProject(org, v)), success: id ? "Changes saved" : "Project created", onDone: (d) => router.push(`/app/${org}/projects/${d.id}`) });
  return (
    <ServerForm state={state} className="panel max-w-3xl space-y-6 p-5 sm:p-7">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="name" label="Project name" className="sm:col-span-2" autoFocus={!id} autoComplete="off" />
        <SelectField name="clientId" label="Client" options={[{ value: "", label: "Choose a client" }, ...clients]} hint={clients.length ? undefined : <>No clients yet. <Link className="link" href={`/app/${org}/clients/new`}>Add one first</Link>.</>} />
        <SelectField name="status" label="Status" options={options(PROJECT_STATUS)} />
        <TextField name="startDate" label="Start date" type="date" /><TextField name="deadline" label="Deadline" type="date" />
        <TextField name="budget" label={`Budget (${currency})`} inputMode="decimal" hint="Your team sees this. The client does not." />
        <AreaField name="description" label="Description" className="sm:col-span-2" hint="The client can read this in their portal." />
      </div>
      <div className="flex gap-2"><Submit>{id ? "Save changes" : "Create project"}</Submit><Button asChild variant="ghost"><Link href={id ? `/app/${org}/projects/${id}` : `/app/${org}/projects`}>Cancel</Link></Button></div>
    </ServerForm>
  );
}
