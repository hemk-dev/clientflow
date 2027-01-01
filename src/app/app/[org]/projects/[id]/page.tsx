import { Archive, ArchiveRestore, FileStack, Pencil, ReceiptText } from "lucide-react";
import Link from "next/link";
import { ActivityList } from "@/components/app/activity-list";
import { Bar, displayName, Empty, Facts, PageHeader, Panel, Status, TabLinks } from "@/components/app/bits";
import { Board } from "@/components/app/board";
import { Comments } from "@/components/app/comments";
import { Files, Uploader } from "@/components/app/files";
import { Live } from "@/components/app/live";
import { Milestones } from "@/components/app/milestones";
import { ProjectTeam } from "@/components/app/project-team";
import { ActionButton } from "@/components/forms/actions";
import { NewTaskButton } from "@/components/forms/task-form";
import { Button } from "@/components/ui/button";
import { date, hours, isPastDue, money } from "@/lib/format";
import { currentStatus } from "@/lib/invoice-status";
import { INVOICE_STATUS, PROJECT_STATUS } from "@/lib/labels";
import { setProjectArchived } from "@/server/actions/workspace";
import { requireStaff } from "@/server/context";
import { prisma } from "@/server/db";
import { orNotFound } from "@/server/page";
import { portalUserIds, projectStaff } from "@/server/services/access";
import { projectProfit } from "@/server/services/analytics";
import { listComments } from "@/server/services/comments";
import { listFiles } from "@/server/services/files";
import { projectOptions, teamOptions } from "@/server/services/options";
import { getProject } from "@/server/services/projects";
import { boardTasks } from "@/server/services/tasks";

export const metadata = { title: "Project" };
const TABS = ["tasks", "milestones", "files", "discussion", "activity"];

export default async function ProjectPage({ params, searchParams }: PageProps<"/app/[org]/projects/[id]">) {
  const { org, id } = await params, sp = await searchParams, ctx = await requireStaff(org);
  const p = await orNotFound(getProject(ctx, id));
  const tab = TABS.find((t) => t === sp.tab) ?? "overview", manage = ctx.can("projects:manage"), seesMoney = ctx.can("invoices:read");
  const base = `/app/${org}`, here = `${base}/projects/${id}`, cur = ctx.org.currency;
  const openId = tab === "milestones" && typeof sp.deliverable === "string" ? p.deliverables.find((d) => d.id === sp.deliverable)?.id : undefined;
  const needPeople = tab === "discussion" || !!openId;
  const [people, clientUsers] = needPeople ? await Promise.all([projectStaff(ctx, id), portalUserIds(ctx, p.clientId).then((ids) => prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } }))]) : [[], []];
  const everyone = [...people, ...clientUsers.map((u) => ({ id: u.id, name: displayName(u) }))];

  return (
    <>
      <PageHeader back={{ href: `${base}/projects`, label: "Projects" }} title={p.name} description={ctx.can("clients:read") ? <Link href={`${base}/clients/${p.client.id}`} className="hover:underline">{p.client.companyName ?? p.client.name}</Link> : p.client.companyName ?? p.client.name} meta={<><Status meta={PROJECT_STATUS[p.status]} />{p.archivedAt && <Status meta={{ label: "Archived", tone: "neutral" }} />}</>}>
        {manage && <ActionButton variant="ghost" size="icon" aria-label={p.archivedAt ? "Restore project" : "Archive project"} action={setProjectArchived.bind(null, org, { id, archived: !p.archivedAt })} success={p.archivedAt ? "Project restored" : "Project archived"}>{p.archivedAt ? <ArchiveRestore /> : <Archive />}</ActionButton>}
        {manage && <Button asChild variant="outline"><Link href={`${here}/edit`}><Pencil />Edit</Link></Button>}
        {ctx.can("tasks:manage") && !p.archivedAt && <NewTaskButton org={org} projectId={id} projects={await projectOptions(ctx)} team={await teamOptions(ctx)} />}
      </PageHeader>
      <TabLinks base={here} active={tab} tabs={[{ key: "overview", label: "Overview" }, { key: "tasks", label: "Tasks", count: p.tasks.length }, { key: "milestones", label: "Milestones" }, { key: "files", label: "Files" }, { key: "discussion", label: "Discussion" }, { key: "activity", label: "Activity" }]} />
      {tab === "overview" && (await overview())}
      {tab === "tasks" && <Board org={org} tasks={await boardTasks(ctx, { project: id })} canMove={ctx.can("tasks:manage")} showProject={false} />}
      {tab === "milestones" && <Milestones org={org} projectId={id} milestones={p.milestones} deliverables={p.deliverables} manage={manage} submit={ctx.can("tasks:manage")} openId={openId}>{openId && (await deliverableThread())}</Milestones>}
      {tab === "files" && (await filesTab())}
      {tab === "discussion" && <div className="max-w-3xl"><Panel title="Project discussion"><Comments org={org} me={ctx.user.id} moderator={manage} target={{ projectId: id }} comments={await listComments(ctx, { projectId: id })} people={everyone} audience="choice" placeholder="Write to the project" /></Panel></div>}
      {tab === "activity" && <div className="max-w-3xl"><Panel title="Timeline"><ActivityList items={await ctx.db.activityLog.findMany({ where: { projectId: id, ...(seesMoney ? {} : { entityType: { not: "invoice" } }) }, orderBy: { createdAt: "desc" }, take: 100, include: { actor: { select: { name: true, email: true, image: true } } } })} /></Panel></div>}
      <Live channel={`private-project-staff-${id}`} />
    </>
  );

  async function deliverableThread() {
    const [files, comments] = await Promise.all([
      ctx.db.attachment.findMany({ where: { deliverableId: openId, status: "READY" }, orderBy: { createdAt: "desc" }, include: { uploadedBy: { select: { name: true, email: true } } } }), listComments(ctx, { projectId: id, deliverableId: openId }),
    ]);
    return <div className="space-y-5"><div className="-mx-4 border-y"><div className="flex items-center justify-between px-5 py-3"><p className="font-semibold">Files</p>{ctx.can("files:manage") && <Uploader compact org={org} target={{ projectId: id, deliverableId: openId }} />}</div><Files org={org} files={files} me={ctx.user.id} manage={ctx.can("files:manage")} controls={false} /></div><Comments org={org} me={ctx.user.id} moderator={manage} target={{ projectId: id, deliverableId: openId }} comments={comments} people={everyone} audience="shared" /></div>;
  }

  async function filesTab() {
    const { rows } = await listFiles(ctx, { project: id });
    return <div className="max-w-4xl space-y-5">{ctx.can("files:manage") && <Uploader org={org} target={{ projectId: id }} />}<div className="panel">{rows.length ? <Files org={org} me={ctx.user.id} manage={ctx.can("files:manage")} files={rows.map((f) => ({ ...f, fixed: !!(f.taskId || f.deliverableId), note: f.task?.title ?? f.deliverable?.title }))} /> : <Empty icon={FileStack} title="No files yet">New files stay with your team until you share them with the client.</Empty>}</div></div>;
  }

  async function overview() {
    const [team, invoices, profit, minutes] = await Promise.all([
      teamOptions(ctx), seesMoney ? ctx.db.invoice.findMany({ where: { projectId: id }, orderBy: { issueDate: "desc" }, take: 20 }) : [],
      ctx.can("reports:read") ? projectProfit(ctx).then((r) => r.find((x) => x.id === id)) : undefined, ctx.db.timeEntry.aggregate({ where: { task: { projectId: id } }, _sum: { minutes: true } }),
    ]);
    const next = p.milestones.find((m) => !m.completedAt), done = p.tasks.filter((t) => t.status === "COMPLETED").length;
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel title="Progress">
            <div className="mb-3 flex items-end justify-between"><p className="font-display text-3xl font-semibold">{p.progress}%</p><p className="text-muted-foreground">{done} of {p.tasks.length} tasks completed</p></div><Bar value={p.progress} label="Project progress" />
            {next && <p className="mt-4">Next milestone: <Link href={`${here}?tab=milestones`} className="link">{next.title}</Link>{next.dueDate && <span className={isPastDue(next.dueDate) ? "font-semibold text-bad" : "text-muted-foreground"}>, due {date(next.dueDate)}</span>}</p>}
          </Panel>
          <Panel title="Description"><p className="break-words whitespace-pre-wrap">{p.description || <span className="text-muted-foreground">No description.</span>}</p></Panel>
          {seesMoney && <Panel title="Invoices" flush action={ctx.can("invoices:manage") && <Link className="link text-sm" href={`${base}/invoices/new?client=${p.clientId}&project=${id}`}>New invoice</Link>}>{invoices.length ? <table className="tbl rows"><tbody>{invoices.map((i) => <tr key={i.id}><td><Link href={`${base}/invoices/${i.id}`} className="font-semibold hover:underline">{i.number}</Link></td><td><Status meta={INVOICE_STATUS[currentStatus(i)]} /></td><td className="hidden sm:table-cell">Due {date(i.dueDate)}</td><td className="num">{money(i.totalCents, i.currency)}</td></tr>)}</tbody></table> : <p className="flex items-center gap-2 p-5 text-muted-foreground"><ReceiptText className="size-4" />Nothing billed yet.</p>}</Panel>}
        </div>
        <div className="min-w-0 space-y-6">
          <Panel title="Details"><Facts items={[["Start date", date(p.startDate)], ["Deadline", p.deadline && <span className={p.status !== "COMPLETED" && isPastDue(p.deadline) ? "font-semibold text-bad" : ""}>{date(p.deadline)}</span>], ["Budget", p.budgetCents > 0 && money(p.budgetCents, cur)], ["Time logged", hours(minutes._sum.minutes ?? 0)], ...(profit ? [["Billed, before tax", money(profit.billed, cur)], ["Cost of time", money(profit.cost, cur)], ["Profit", `${money(profit.profit, cur)}${profit.margin !== null ? ` (${profit.margin}%)` : ""}`]] as [string, string][] : [])]} /></Panel>
          <Panel title="Team"><ProjectTeam org={org} projectId={id} members={p.members} team={team} manage={manage} /></Panel>
        </div>
      </div>
    );
  }
}
