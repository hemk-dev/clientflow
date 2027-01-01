"use client";
import { X } from "lucide-react";
import { setProjectMember } from "@/server/actions/workspace";
import type { Option } from "@/server/services/options";
import { ConfirmButton, useAction } from "../forms/actions";
import { displayName, Face } from "./bits";

export function ProjectTeam({ org, projectId, members, team, manage }: { org: string; projectId: string; members: { user: { id: string; name: string | null; email: string; image: string | null }; isLead: boolean }[]; team: Option[]; manage: boolean }) {
  const { pending, run } = useAction(), free = team.filter((t) => !members.some((m) => m.user.id === t.value));
  return (
    <div>
      <ul className="space-y-3">{members.map((m) => <li key={m.user.id} className="flex items-center gap-3"><Face person={m.user} /><span className="min-w-0 flex-1 truncate font-medium">{displayName(m.user)}</span>{m.isLead && <span className="text-sm text-muted-foreground">Lead</span>}{manage && <ConfirmButton variant="ghost" size="icon-xs" aria-label={`Remove ${displayName(m.user)}`} action={setProjectMember.bind(null, org, { projectId, userId: m.user.id, on: false })} title={`Remove ${displayName(m.user)}?`} description="Their open tasks in this project become unassigned." confirm="Remove"><X /></ConfirmButton>}</li>)}</ul>
      {!members.length && <p className="text-muted-foreground">Nobody is assigned.</p>}
      {manage && free.length > 0 && <select aria-label="Add someone to this project" className="field mt-4" value="" disabled={pending} onChange={(e) => { const userId = e.target.value; if (userId) run(() => setProjectMember(org, { projectId, userId, on: true })); }}><option value="">Add someone</option>{free.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>}
    </div>
  );
}
