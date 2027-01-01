import { Trash2 } from "lucide-react";
import Link from "next/link";
import { ActivityList } from "@/components/app/activity-list";
import { displayName, Face, Facts, PageHeader, Panel, Status } from "@/components/app/bits";
import { Comments } from "@/components/app/comments";
import { Files, Uploader } from "@/components/app/files";
import { Live } from "@/components/app/live";
import { Dependencies, EditTask, Subtasks, TimeLog } from "@/components/app/task-parts";
import { ConfirmButton } from "@/components/forms/actions";
import { date, inputDate, isPastDue } from "@/lib/format";
import { TASK_PRIORITY, TASK_STATUS } from "@/lib/labels";
import { deleteTask } from "@/server/actions/workspace";
import { requireStaff } from "@/server/context";
import { orNotFound } from "@/server/page";
import { portalUserIds, projectStaff } from "@/server/services/access";
import { listComments } from "@/server/services/comments";
import { projectOptions, teamOptions } from "@/server/services/options";
import { getTask } from "@/server/services/tasks";
import { prisma } from "@/server/db";

export const metadata = { title: "Task" };

export default async function TaskPage({ params }: PageProps<"/app/[org]/tasks/[id]">) {
  const { org, id } = await params, ctx = await requireStaff(org);
  const t = await orNotFound(getTask(ctx, id)), edit = ctx.can("tasks:manage"), shared = t.visibility === "SHARED";
  const [comments, people, team, projects, siblings, activity, clientUsers] = await Promise.all([
    listComments(ctx, { projectId: t.projectId, taskId: id }), projectStaff(ctx, t.projectId), teamOptions(ctx), projectOptions(ctx),
    ctx.db.task.findMany({ where: { projectId: t.projectId, id: { notIn: [id, ...t.blockedBy.map((b) => b.dependsOnId)] } }, select: { id: true, title: true }, orderBy: { createdAt: "desc" }, take: 200 }),
    ctx.db.activityLog.findMany({ where: { entityType: "task", entityId: id }, orderBy: { createdAt: "desc" }, take: 30, include: { actor: { select: { name: true, email: true, image: true } } } }),
    shared ? portalUserIds(ctx, t.project.clientId).then((ids) => prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } })) : [],
  ]);
  const late = t.status !== "COMPLETED" && isPastDue(t.dueDate);
  return (
    <>
      <PageHeader back={{ href: `/app/${org}/projects/${t.projectId}?tab=tasks`, label: t.project.name }} title={t.title} meta={<><Status meta={TASK_STATUS[t.status]} /><Status meta={TASK_PRIORITY[t.priority]} /></>}>
        {edit && <EditTask key={t.updatedAt.toISOString()} org={org} id={id} team={team} projects={projects} defaults={{ projectId: t.projectId, title: t.title, description: t.description ?? "", status: t.status, priority: t.priority, assigneeId: t.assigneeId ?? "", milestoneId: t.milestoneId ?? "", dueDate: inputDate(t.dueDate), estimateHours: t.estimateMinutes ? (t.estimateMinutes / 60).toFixed(2).replace(/\.?0+$/, "") : "", shared }} />}
        {edit && (ctx.can("projects:manage") || t.createdById === ctx.user.id) && <ConfirmButton action={deleteTask.bind(null, org, { id })} success="Task deleted" to={`/app/${org}/tasks`} variant="ghost" size="icon" aria-label="Delete task" title="Delete this task?" description="Its comments, files and logged time are deleted too." confirm="Delete task"><Trash2 /></ConfirmButton>}
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel title="Description"><p className="break-words whitespace-pre-wrap">{t.description || <span className="text-muted-foreground">No description.</span>}</p></Panel>
          <Panel title={`Subtasks${t.subtasks.length ? ` (${t.subtasks.filter((s) => s.done).length} of ${t.subtasks.length})` : ""}`}><Subtasks org={org} taskId={id} items={t.subtasks} edit={edit} /></Panel>
          <Panel title="Files" flush action={ctx.can("files:manage") && <Uploader compact org={org} target={{ projectId: t.projectId, taskId: id }} />}>{t.attachments.length ? <Files org={org} me={ctx.user.id} manage={ctx.can("files:manage")} controls={false} files={t.attachments} /> : <p className="p-5 text-muted-foreground">No files attached.</p>}</Panel>
          <Panel title="Comments"><Comments org={org} me={ctx.user.id} moderator={ctx.can("projects:manage")} target={{ projectId: t.projectId, taskId: id }} comments={comments} people={[...people, ...clientUsers.map((u) => ({ id: u.id, name: displayName(u) }))]} audience={shared ? "choice" : "internal"} key={String(shared)} /></Panel>
        </div>
        <div className="min-w-0 space-y-6">
          <Panel title="Details"><Facts items={[["Assigned to", t.assignee && <span className="flex items-center gap-2"><Face person={t.assignee} size={24} />{displayName(t.assignee)}</span>], ["Due", t.dueDate && <span className={late ? "font-semibold text-bad" : ""}>{date(t.dueDate)}{late && ", overdue"}</span>], ["Project", <Link key="p" className="link" href={`/app/${org}/projects/${t.projectId}`}>{t.project.name}</Link>], ["Milestone", t.milestone?.title], ["Client portal", shared ? "Visible to the client" : "Team only"], ["Created", `${date(t.createdAt)}${t.createdBy ? ` by ${displayName(t.createdBy)}` : ""}`]]} /></Panel>
          <Panel title="Dependencies"><Dependencies org={org} taskId={id} edit={edit} blockedBy={t.blockedBy.map((b) => b.dependsOn)} blocks={t.blocks.map((b) => b.task)} candidates={siblings.map((s) => ({ value: s.id, label: s.title }))} /></Panel>
          <Panel title="Time"><TimeLog org={org} taskId={id} entries={t.timeEntries} estimate={t.estimateMinutes} me={ctx.user.id} manage={ctx.can("projects:manage")} edit={edit} /></Panel>
          <Panel title="History"><ActivityList items={activity} /></Panel>
        </div>
      </div>
      <Live channel={`private-project-staff-${t.projectId}`} />
    </>
  );
}
