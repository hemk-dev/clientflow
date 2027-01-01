"use client";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canAssignRole, ROLE_HELP, ROLE_LABELS } from "@/lib/permissions";
import { inviteClientSchema, inviteSchema } from "@/lib/validation";
import { inviteClientUser, inviteMember } from "@/server/actions/workspace";
import type { Role } from "@/generated/prisma/enums";
import { FormDialog } from "./actions";
import { SelectField, ServerForm, Submit, TextField, useServerForm } from "./form";

function ClientInvite({ org, clientId, email, close }: { org: string; clientId: string; email: string; close: () => void }) {
  const state = useServerForm({ schema: inviteClientSchema, defaults: { clientId, email }, action: (v) => inviteClientUser(org, v), success: "Invitation sent", onDone: close });
  return <ServerForm state={state}><TextField name="email" label="Their email" type="email" /><Submit>Send invitation</Submit></ServerForm>;
}
export function InviteClientDialog(p: { org: string; clientId: string; email: string }) {
  return <FormDialog title="Invite to the client portal" description="They will see their own projects, shared files and invoices, and nothing else." trigger={<Button variant="outline" size="sm"><UserPlus />Invite</Button>}>{(close) => <ClientInvite {...p} close={close} />}</FormDialog>;
}

function MemberInvite({ org, role, close }: { org: string; role: Role; close: () => void }) {
  const roles = (["MEMBER", "MANAGER", "ADMIN", "OWNER"] as const).filter((r) => canAssignRole(role, r));
  const state = useServerForm({ schema: inviteSchema, defaults: { email: "", role: "MEMBER" as (typeof roles)[number] }, action: (v) => inviteMember(org, v), success: "Invitation sent", onDone: close });
  return (
    <ServerForm state={state}>
      <TextField name="email" label="Work email" type="email" autoComplete="off" />
      <SelectField name="role" label="Role" options={roles.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} />
      <ul className="space-y-1 text-sm text-muted-foreground">{roles.map((r) => <li key={r}><span className="font-semibold text-foreground">{ROLE_LABELS[r]}.</span> {ROLE_HELP[r]}</li>)}</ul>
      <Submit>Send invitation</Submit>
    </ServerForm>
  );
}
export function InviteMemberDialog(p: { org: string; role: Role }) {
  return <FormDialog title="Invite someone to the team" trigger={<Button><UserPlus />Invite</Button>}>{(close) => <MemberInvite {...p} close={close} />}</FormDialog>;
}
