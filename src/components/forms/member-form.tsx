"use client";
import { useWatch } from "react-hook-form";
import type { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { ALL_PERMISSIONS, canAssignRole, PERMISSIONS, resolvePermissions, ROLE_HELP, ROLE_LABELS, type Permission } from "@/lib/permissions";
import { memberSchema } from "@/lib/validation";
import { updateMember } from "@/server/actions/workspace";
import { SelectField, ServerForm, Submit, TextField, useServerForm } from "./form";

type V = z.input<typeof memberSchema>;
export function MemberForm({ org, defaults, actor, self, currency, mine }: { org: string; defaults: V; actor: Role; self: boolean; currency: string; mine: Permission[] }) {
  const state = useServerForm({ schema: memberSchema, defaults, action: (v: V) => updateMember(org, v), success: "Changes saved" });
  const [role, grants, revokes] = useWatch({ control: state.form.control, name: ["role", "grants", "revokes"] }) as [V["role"], string[], string[]];
  const base = resolvePermissions(role), now = resolvePermissions(role, grants, revokes);
  const roles = (["OWNER", "ADMIN", "MANAGER", "MEMBER"] as const).filter((r) => canAssignRole(actor, r));
  const toggle = (p: Permission, on: boolean) => {
    const normal = base.includes(p), without = (l: string[]) => l.filter((x) => x !== p);
    state.form.setValue("grants", on && !normal ? [...without(grants), p] : without(grants), { shouldDirty: true });
    state.form.setValue("revokes", !on && normal ? [...without(revokes), p] : without(revokes), { shouldDirty: true });
  };
  return (
    <ServerForm state={state} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField name="role" label="Role" options={roles.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} hint={ROLE_HELP[role]} /><TextField name="jobTitle" label="Job title" />
        <TextField name="hourlyCost" label={`Hourly cost (${currency})`} inputMode="decimal" hint="Used for project profit. Applies to time logged from now on." /><TextField name="weeklyHours" label="Hours per week" type="number" min={0} max={100} hint="Used for workload." />
      </div>
      {role !== "OWNER" && !self && <fieldset className="border-t pt-5"><legend className="float-left mb-1 w-full font-semibold">Permissions</legend><p className="clear-both mb-4 text-sm text-muted-foreground">Ticked boxes follow the role. Change one to make an exception for this person.</p>
        <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">{ALL_PERMISSIONS.map((p) => { const on = now.includes(p), changed = on !== base.includes(p); return <label key={p} className="flex items-start gap-2.5 text-[0.925rem]"><input type="checkbox" className="mt-0.5 size-4.5 shrink-0 accent-(--primary)" checked={on} disabled={!on && !mine.includes(p)} onChange={(e) => toggle(p, e.target.checked)} /><span>{PERMISSIONS[p]}{changed && <span className="ml-1.5 text-sm font-semibold text-warn">{on ? "added" : "removed"}</span>}</span></label>; })}</div></fieldset>}
      <Submit>Save changes</Submit>
    </ServerForm>
  );
}
