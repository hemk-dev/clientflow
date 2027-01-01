import { notFound } from "next/navigation";
import Link from "next/link";
import { ActivityList } from "@/components/app/activity-list";
import { Facts, Figure, Figures, PageHeader, Panel, Status } from "@/components/app/bits";
import { ConfirmButton } from "@/components/forms/actions";
import { MemberForm } from "@/components/forms/member-form";
import { ago, date, hours, isPastDue } from "@/lib/format";
import { TASK_STATUS } from "@/lib/labels";
import { canAssignRole, ROLE_LABELS } from "@/lib/permissions";
import { removeMember } from "@/server/actions/workspace";
import { requireStaff } from "@/server/context";
import { projectScope, taskScope } from "@/server/services/access";
import { lastDays, teamReport } from "@/server/services/analytics";

export const metadata = { title: "Team member" };
export default async function MemberPage({ params }: PageProps<"/app/[org]/team/[id]">) {
  const { org, id } = await params, ctx = await requireStaff(org, "team:read");
  const m = await ctx.db.organizationMember.findFirst({ where: { id, role: { not: "CLIENT" } }, include: { user: { select: { name: true, email: true, image: true, phone: true, title: true, timezone: true, lastActiveAt: true } } } });
  if (!m) notFound();
  const { from, to } = lastDays(90), base = `/app/${org}`, self = m.userId === ctx.user.id, name = m.user.name ?? m.user.email;
  const [report, tasks, projects, activity] = await Promise.all([
    teamReport(ctx, from, to).then((r) => r.find((x) => x.memberId === id)!),
    ctx.db.task.findMany({ where: { AND: [taskScope(ctx), { assigneeId: m.userId, status: { not: "COMPLETED" }, project: { archivedAt: null } }] }, orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }], take: 20, include: { project: { select: { name: true } } } }),
    ctx.db.project.findMany({ where: { AND: [projectScope(ctx), { archivedAt: null, members: { some: { userId: m.userId } } }] }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ctx.db.activityLog.findMany({ where: { actorId: m.userId, ...(ctx.can("projects:read_all") ? {} : { project: projectScope(ctx) }), ...(ctx.can("invoices:read") ? {} : { entityType: { not: "invoice" } }) }, orderBy: { createdAt: "desc" }, take: 20, include: { actor: { select: { name: true, email: true, image: true } } } }),
  ]);
  const editable = ctx.can("team:manage") && canAssignRole(ctx.member.role, m.role), removable = self || editable;
  return (
    <>
      <PageHeader back={{ href: `${base}/team`, label: "Team" }} title={name} description={[ROLE_LABELS[m.role], m.jobTitle ?? m.user.title].filter(Boolean).join(", ")}>
        {removable && <ConfirmButton variant="outline" action={removeMember.bind(null, org, { id })} success={self ? "You left the workspace" : "Removed from the workspace"} to={self ? "/app" : `${base}/team`} title={self ? `Leave ${ctx.org.name}?` : `Remove ${name}?`} description="Access ends right away, and open tasks become unassigned. Past work, comments and logged time stay." confirm={self ? "Leave workspace" : "Remove"}>{self ? "Leave workspace" : "Remove"}</ConfirmButton>}
      </PageHeader>
      <Figures><Figure label="Workload" value={`${report.load}%`} note={`${hours(report.openMinutes)} of ${m.weeklyHours}h`} alert={report.load > 100} /><Figure label="Open tasks" value={report.openTasks} note={`${report.overdue} overdue`} alert={report.overdue > 0} /><Figure label="Completed, 90 days" value={report.completed} note={report.onTime === null ? "None yet" : `${report.onTime}% on time`} /><Figure label="Logged, 90 days" value={hours(report.loggedMinutes)} /></Figures>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel title="Open tasks" flush>{tasks.length ? <ul className="divide-y">{tasks.map((t) => <li key={t.id}><Link href={`${base}/tasks/${t.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-muted/50"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{t.title}</span><span className="block truncate text-sm text-muted-foreground">{t.project.name}</span></span><span className={`hidden text-sm sm:block ${isPastDue(t.dueDate) ? "font-semibold text-bad" : "text-muted-foreground"}`}>{date(t.dueDate)}</span><Status meta={TASK_STATUS[t.status]} /></Link></li>)}</ul> : <p className="p-5 text-muted-foreground">No open tasks.</p>}</Panel>
          {editable && <Panel title="Role and profile"><MemberForm org={org} actor={ctx.member.role} self={self} currency={ctx.org.currency} mine={ctx.permissions} defaults={{ memberId: id, role: m.role as "OWNER", jobTitle: m.jobTitle ?? "", hourlyCost: m.hourlyCostCents ? String(m.hourlyCostCents / 100) : "", weeklyHours: m.weeklyHours, grants: m.grants, revokes: m.revokes }} /></Panel>}
        </div>
        <div className="min-w-0 space-y-6">
          <Panel title="Contact"><Facts items={[["Email", <a key="e" className="link" href={`mailto:${m.user.email}`}>{m.user.email}</a>], ["Phone", m.user.phone], ["Time zone", m.user.timezone], ["Joined", date(m.createdAt)], ["Last active", m.user.lastActiveAt && ago(m.user.lastActiveAt)]]} /></Panel>
          <Panel title="Projects">{projects.length ? <ul className="space-y-2">{projects.map((p) => <li key={p.id}><Link className="link" href={`${base}/projects/${p.id}`}>{p.name}</Link></li>)}</ul> : <p className="text-muted-foreground">Not on any project.</p>}</Panel>
          <Panel title="Activity"><ActivityList items={activity} /></Panel>
        </div>
      </div>
    </>
  );
}
