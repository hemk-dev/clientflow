import Link from "next/link";
import { Bar, Face, PageHeader, Panel, Status } from "@/components/app/bits";
import { ActionButton } from "@/components/forms/actions";
import { InviteMemberDialog } from "@/components/forms/invite-forms";
import { ago, hours } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/permissions";
import { revokeInvitation } from "@/server/actions/workspace";
import { requireStaff } from "@/server/context";
import { lastDays, teamReport } from "@/server/services/analytics";

export const metadata = { title: "Team" };
export default async function TeamPage({ params }: PageProps<"/app/[org]/team">) {
  const { org } = await params, ctx = await requireStaff(org, "team:read"), manage = ctx.can("team:manage"), { from, to } = lastDays(30);
  const [team, invites] = await Promise.all([teamReport(ctx, from, to), manage ? ctx.db.invitation.findMany({ where: { status: "PENDING", role: { not: "CLIENT" } }, orderBy: { createdAt: "desc" } }) : []]);
  return (
    <>
      <PageHeader title="Team" description="Workload compares open estimates with one week of each person's hours.">{manage && <InviteMemberDialog org={org} role={ctx.member.role} />}</PageHeader>
      <div className="panel overflow-x-auto"><table className="tbl rows">
        <thead><tr><th>Person</th><th>Workload</th><th className="num hidden sm:table-cell">Open</th><th className="num hidden sm:table-cell">Overdue</th><th className="num hidden md:table-cell">Done, 30 days</th><th className="num hidden lg:table-cell">On time</th><th className="num hidden lg:table-cell">Logged</th></tr></thead>
        <tbody>{team.map((m) => <tr key={m.memberId}>
          <td><Link href={`/app/${org}/team/${m.memberId}`} className="flex items-center gap-3"><Face person={m} size={34} /><span className="min-w-0"><span className="block font-semibold hover:underline">{m.name}</span><span className="block text-sm text-muted-foreground">{[ROLE_LABELS[m.role], m.jobTitle].filter(Boolean).join(", ")}</span></span></Link></td>
          <td className="min-w-36"><div className="flex items-center gap-3"><div className="w-24"><Bar value={m.load} label={`${m.name} workload`} tone={m.load > 100 ? "bad" : m.load > 80 ? "warn" : "good"} /></div><span className={`text-sm tabular-nums ${m.load > 100 ? "font-semibold text-bad" : ""}`}>{m.load}%</span></div><span className="text-sm text-muted-foreground">{hours(m.openMinutes)} of {m.weeklyHours}h</span></td>
          <td className="num hidden sm:table-cell">{m.openTasks}</td><td className={`num hidden sm:table-cell ${m.overdue ? "font-semibold text-bad" : ""}`}>{m.overdue}</td><td className="num hidden md:table-cell">{m.completed}</td><td className="num hidden lg:table-cell">{m.onTime === null ? "—" : `${m.onTime}%`}</td><td className="num hidden lg:table-cell">{hours(m.loggedMinutes)}</td>
        </tr>)}</tbody></table></div>
      {invites.length > 0 && <Panel title="Waiting to join" flush className="mt-6"><ul className="divide-y">{invites.map((i) => <li key={i.id} className="flex items-center gap-4 px-5 py-3"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{i.email}</span><span className="text-sm text-muted-foreground">{i.expiresAt < new Date() ? "Expired. Invite them again to send a new link." : `Invited ${ago(i.createdAt)}`}</span></span><Status meta={{ label: ROLE_LABELS[i.role], tone: "neutral" }} /><ActionButton variant="ghost" size="sm" action={revokeInvitation.bind(null, org, { id: i.id })} success="Invitation withdrawn">Withdraw</ActionButton></li>)}</ul></Panel>}
    </>
  );
}
