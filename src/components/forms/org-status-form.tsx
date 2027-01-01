"use client";
import { ORG_STATUS } from "@/lib/labels";
import { options } from "@/lib/form-options";
import { orgStatusSchema } from "@/lib/validation";
import { setOrganizationStatus } from "@/server/actions/admin";
import { AreaField, SelectField, ServerForm, Submit, useServerForm } from "./form";
export function OrgStatusForm({ id, status, reason }: { id: string; status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED"; reason: string }) {
  const state = useServerForm({ schema: orgStatusSchema, defaults: { organizationId: id, status, reason }, action: (v) => setOrganizationStatus(v), success: "Status updated" });
  return <ServerForm state={state}><SelectField name="status" label="Status" options={options(ORG_STATUS)} hint="Anything but Active blocks every member and portal user at once. No data is deleted." /><AreaField name="reason" label="Reason" rows={2} hint="Shown to the people who are blocked." /><Submit>Update status</Submit></ServerForm>;
}
