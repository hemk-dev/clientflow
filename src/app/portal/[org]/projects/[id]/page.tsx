import { CheckCircle2, Circle, FileStack, ListTodo } from "lucide-react";
import Link from "next/link";
import { ActivityList } from "@/components/app/activity-list";
import { Bar, displayName, Empty, Face, PageHeader, Panel, Status, TabLinks } from "@/components/app/bits";
import { Comments } from "@/components/app/comments";
import { Files, Uploader } from "@/components/app/files";
import { Live } from "@/components/app/live";
import { ReviewButtons, type DeliverableRow } from "@/components/app/milestones";
import { Button } from "@/components/ui/button";
import { date } from "@/lib/format";
import { DELIVERABLE_STATUS, PROJECT_STATUS, TASK_STATUS } from "@/lib/labels";
import { requirePortal } from "@/server/context";
import { orNotFound } from "@/server/page";
import { projectStaff } from "@/server/services/access";
import { listComments } from "@/server/services/comments";
import { listFiles } from "@/server/services/files";
import { getProject } from "@/server/services/projects";
import { taskScope } from "@/server/services/access";

export const metadata = { title: "Project" };
export default async function PortalProject({ params, searchParams }: PageProps<"/portal/[org]/projects/[id]">) {
  const { org, id } = await params, sp = await searchParams, ctx = await requirePortal(org), p = await orNotFound(getProject(ctx, id));
  const tab = ["tasks", "files", "discussion"].find((t) => t === sp.tab) ?? "progress", here = `/portal/${org}/projects/${id}`, me = ctx.user.id;
  const open = tab === "progress" ? p.deliverables.find((d) => d.id === sp.deliverable) : undefined;
  const team = (await projectStaff(ctx, id)).filter((s) => s.assigned);

  const deliverable = async (d: DeliverableRow) => {
    const isOpen = d.id === open?.id;
    return (
      <li key={d.id} className={`rounded-lg border bg-card ${d.status === "IN_REVIEW" ? "border-l-4 border-l-marigold" : ""}`}>
        <div className="flex flex-wrap items-center gap-3 px-5 py-4"><div className="min-w-0 flex-1 basis-52"><p className="font-semibold">{d.title}</p><p className="text-sm text-muted-foreground">{d._count.attachments} {d._count.attachments === 1 ? "file" : "files"}, {d._count.comments} {d._count.comments === 1 ? "comment" : "comments"}</p></div><Status meta={d.status === "IN_REVIEW" ? { label: "Needs your review", tone: "warn" } : d.status === "PENDING" ? { label: "In the works", tone: "neutral" } : DELIVERABLE_STATUS[d.status]} /><Button asChild size="sm" variant={d.status === "IN_REVIEW" && !isOpen ? "default" : "outline"}><Link scroll={false} href={isOpen ? here : `${here}?deliverable=${d.id}`}>{isOpen ? "Close" : d.status === "IN_REVIEW" ? "Review" : "Open"}</Link></Button></div>
        {isOpen && await thread(d)}
      </li>
    );
  };
  const thread = async (d: DeliverableRow) => {
    const [files, comments] = await Promise.all([ctx.db.attachment.findMany({ where: { deliverableId: d.id, status: "READY" }, orderBy: { createdAt: "desc" }, include: { uploadedBy: { select: { name: true, email: true } } } }), listComments(ctx, { projectId: id, deliverableId: d.id })]);
    return (
      <div className="border-t">
        <div className="space-y-4 p-5">{d.description && <p className="whitespace-pre-wrap">{d.description}</p>}{d.status === "IN_REVIEW" && <ReviewButtons org={org} id={d.id} />}{d.status === "REVISION_REQUESTED" && d.reviewNote && <p className="rounded-md bg-warn-bg px-3.5 py-2.5 whitespace-pre-wrap text-warn">You asked for: {d.reviewNote}</p>}{d.status === "APPROVED" && <p className="text-good">Approved on {date(d.reviewedAt)}.</p>}</div>
        <div className="border-y"><div className="flex items-center justify-between px-5 py-3"><p className="font-semibold">Files</p><Uploader compact org={org} target={{ projectId: id, deliverableId: d.id }} /></div>{files.length > 0 && <Files org={org} files={files} me={me} manage={false} />}</div>
        <div className="p-5"><Comments org={org} me={me} target={{ projectId: id, deliverableId: d.id }} comments={comments} people={team} audience="shared" /></div>
      </div>
    );
  };

  const progress = async () => {
    const loose = p.deliverables.filter((d) => !p.milestones.some((m) => m.id === d.milestoneId));
    const updates = await ctx.db.activityLog.findMany({ where: { projectId: id, visibility: "SHARED" }, orderBy: { createdAt: "desc" }, take: 12, include: { actor: { select: { name: true, email: true, image: true } } } });
    return (
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="mb-8"><div className="mb-3 flex items-end justify-between"><span className="font-display text-4xl font-semibold tracking-tight">{p.progress}%</span>{p.deadline && <span className="text-muted-foreground">Due {date(p.deadline)}</span>}</div><Bar value={p.progress} label="Project progress" />{p.description && <p className="mt-5 whitespace-pre-wrap text-muted-foreground">{p.description}</p>}</div>
          {p.milestones.length > 0 && <ol>{await Promise.all(p.milestones.map(async (m, i) => <li key={m.id} className="relative flex gap-4 pb-8">{i < p.milestones.length - 1 && <span aria-hidden className="absolute top-8 bottom-0 left-[11px] w-px bg-input" />}{m.completedAt ? <CheckCircle2 className="mt-0.5 size-6 shrink-0 bg-background text-chart-1" aria-label="Completed" /> : <Circle className="mt-0.5 size-6 shrink-0 bg-background text-muted-foreground" aria-label="Not finished" />}<div className="min-w-0 flex-1"><h2 className="text-lg font-semibold">{m.title}</h2><p className="text-sm text-muted-foreground">{m.completedAt ? `Completed ${date(m.completedAt)}` : m.dueDate ? `Planned for ${date(m.dueDate)}` : "Date to be agreed"}</p>{m.description && <p className="mt-1">{m.description}</p>}<ul className="mt-3 space-y-3">{await Promise.all(p.deliverables.filter((d) => d.milestoneId === m.id).map(deliverable))}</ul></div></li>))}</ol>}
          {loose.length > 0 && <>{p.milestones.length > 0 && <h2 className="mb-3 text-lg font-semibold">Other deliverables</h2>}<ul className="space-y-3">{await Promise.all(loose.map(deliverable))}</ul></>}
          {!p.milestones.length && !p.deliverables.length && <p className="text-muted-foreground">Milestones will be listed here once they are planned.</p>}
        </div>
        <div className="min-w-0 space-y-6"><Panel title="Your team">{team.length ? <ul className="space-y-3">{team.map((t) => <li key={t.id} className="flex items-center gap-3 font-medium"><Face person={t} />{t.name}</li>)}</ul> : <p className="text-muted-foreground">Not assigned yet.</p>}<Button asChild variant="outline" size="sm" className="mt-5"><Link href={`${here}?tab=discussion`}>Write to the team</Link></Button></Panel><Panel title="Updates"><ActivityList items={updates} /></Panel></div>
      </div>
    );
  };
  const tasks = async () => {
    const rows = await ctx.db.task.findMany({ where: { AND: [taskScope(ctx), { projectId: id }] }, orderBy: [{ status: "asc" }, { dueDate: { sort: "asc", nulls: "last" } }] });
    const comments = rows.length ? await Promise.all(rows.map((t) => listComments(ctx, { projectId: id, taskId: t.id }))) : [];
    return <div className="panel max-w-4xl">{rows.length ? <ul className="divide-y">{rows.map((t, i) => <li key={t.id}><details className="group"><summary className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 marker:content-none"><span className="min-w-0 flex-1 basis-52 font-medium group-open:underline">{t.title}</span>{t.dueDate && <span className="text-sm text-muted-foreground">{date(t.dueDate)}</span>}<Status meta={TASK_STATUS[t.status]} /></summary><div className="border-t bg-background/60 p-5">{t.description && <p className="mb-5 whitespace-pre-wrap">{t.description}</p>}<Comments org={org} me={me} target={{ projectId: id, taskId: t.id }} comments={comments[i]} people={team} audience="shared" /></div></details></li>)}</ul> : <Empty icon={ListTodo} title="No shared tasks">The team can share tasks here when they need something from you, or to show detail.</Empty>}</div>;
  };
  const files = async () => { const { rows } = await listFiles(ctx, { project: id }); return <div className="max-w-4xl space-y-5"><Uploader org={org} target={{ projectId: id }} shared /><div className="panel">{rows.length ? <Files org={org} me={me} manage={false} files={rows.map((f) => ({ ...f, note: f.deliverable?.title ?? f.task?.title }))} /> : <Empty icon={FileStack} title="No files yet">Briefs, logos, contracts: add anything the team needs.</Empty>}</div></div>; };
  return (
    <>
      <PageHeader back={{ href: `/portal/${org}`, label: "Overview" }} title={p.name} meta={<Status meta={PROJECT_STATUS[p.status]} />} />
      <TabLinks base={here} active={tab} tabs={[{ key: "progress", label: "Progress" }, { key: "tasks", label: "Tasks" }, { key: "files", label: "Files" }, { key: "discussion", label: "Discussion" }]} />
      {tab === "progress" && await progress()}{tab === "tasks" && await tasks()}{tab === "files" && await files()}
      {tab === "discussion" && <div className="max-w-3xl"><Panel title={`Talk to ${ctx.org.name}`}><Comments org={org} me={me} target={{ projectId: id }} comments={await listComments(ctx, { projectId: id })} people={team.map((t) => ({ id: t.id, name: displayName(t) }))} audience="shared" placeholder="Write a message" /></Panel></div>}
      <Live channel={`private-project-client-${id}`} />
    </>
  );
}
