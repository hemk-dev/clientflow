"use client";
import { CheckCircle2, Circle, Flag, Package, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import type { DeliverableStatus } from "@/generated/prisma/enums";
import { ago, date, inputDate, isPastDue } from "@/lib/format";
import { DELIVERABLE_STATUS } from "@/lib/labels";
import { deliverableSchema, milestoneSchema, reviewSchema } from "@/lib/validation";
import { deleteDeliverable, deleteMilestone, reviewDeliverable, saveDeliverable, saveMilestone, submitDeliverable, toggleMilestone } from "@/server/actions/workspace";
import { ActionButton, ConfirmButton, FormDialog } from "../forms/actions";
import { AreaField, SelectField, ServerForm, Submit, TextField, useServerForm } from "../forms/form";
import { Empty, Status } from "./bits";

export type MilestoneRow = { id: string; title: string; description: string | null; dueDate: Date | null; completedAt: Date | null };
export type DeliverableRow = { id: string; milestoneId: string | null; title: string; description: string | null; status: DeliverableStatus; reviewNote: string | null; reviewedAt: Date | null; submittedAt: Date | null; _count: { comments: number; attachments: number } };

function MilestoneForm({ org, id, defaults, close }: { org: string; id: string | null; defaults: z.input<typeof milestoneSchema>; close: () => void }) {
  const state = useServerForm({ schema: milestoneSchema, defaults, action: (values) => saveMilestone(org, { id, values }), success: "Milestone saved", onDone: close });
  return <ServerForm state={state}><TextField name="title" label="Milestone" autoFocus /><TextField name="dueDate" label="Due date" type="date" /><AreaField name="description" label="Description" rows={3} /><Submit>Save milestone</Submit></ServerForm>;
}
function DeliverableForm({ org, id, defaults, milestones, close }: { org: string; id: string | null; defaults: z.input<typeof deliverableSchema>; milestones: MilestoneRow[]; close: () => void }) {
  const state = useServerForm({ schema: deliverableSchema, defaults, action: (values) => saveDeliverable(org, { id, values }), success: "Deliverable saved", onDone: close });
  return <ServerForm state={state}><TextField name="title" label="Deliverable" autoFocus placeholder="Homepage design" /><SelectField name="milestoneId" label="Milestone" options={[{ value: "", label: "None" }, ...milestones.map((m) => ({ value: m.id, label: m.title }))]} /><AreaField name="description" label="What the client should look at" rows={3} /><Submit>Save deliverable</Submit></ServerForm>;
}

export function ReviewButtons({ org, id, onBehalf }: { org: string; id: string; onBehalf?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ConfirmButton safe size="sm" action={reviewDeliverable.bind(null, org, { id, decision: "APPROVED", note: "" })} success="Approved" title={onBehalf ? "Approve for the client?" : "Approve this deliverable?"} description={onBehalf ? "Use this when the client told you directly. The timeline will say it was recorded on their behalf." : "The team will be told it is good to go."} confirm="Approve">Approve</ConfirmButton>
      <FormDialog title="Request changes" trigger={<Button size="sm" variant="outline">Request changes</Button>}>{(close) => <ReviseForm org={org} id={id} close={close} />}</FormDialog>
    </div>
  );
}
function ReviseForm({ org, id, close }: { org: string; id: string; close: () => void }) {
  const state = useServerForm({ schema: reviewSchema, defaults: { id, decision: "REVISION_REQUESTED", note: "" }, action: (v) => reviewDeliverable(org, v), success: "Changes requested", onDone: close });
  return <ServerForm state={state}><AreaField name="note" label="What should change?" autoFocus /><Submit>Send to the team</Submit></ServerForm>;
}

type Props = { org: string; projectId: string; milestones: MilestoneRow[]; deliverables: DeliverableRow[]; manage: boolean; submit: boolean; openId?: string; children?: React.ReactNode };
/** `children` is the open deliverable's thread, rendered on the server. */
export function Milestones({ org, projectId, milestones, deliverables, manage, submit, openId, children }: Props) {
  const router = useRouter(), here = `/app/${org}/projects/${projectId}?tab=milestones`;
  const item = (d: DeliverableRow) => {
    const open = d.id === openId, ready = d.status === "PENDING" || d.status === "REVISION_REQUESTED";
    return (
      <li key={d.id} id={d.id} className="scroll-mt-20 rounded-lg border bg-card">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <Package className="size-4.5 shrink-0 text-primary" aria-hidden />
          <button type="button" aria-expanded={open} className="min-w-0 flex-1 text-left" onClick={() => router.push(open ? here : `${here}&deliverable=${d.id}`, { scroll: false })}><span className="block font-semibold">{d.title}</span><span suppressHydrationWarning className="block text-sm text-muted-foreground">{[`${d._count.attachments} ${d._count.attachments === 1 ? "file" : "files"}`, `${d._count.comments} ${d._count.comments === 1 ? "comment" : "comments"}`, d.status === "IN_REVIEW" && d.submittedAt && `sent ${ago(d.submittedAt)}`].filter(Boolean).join(", ")}</span></button>
          <Status meta={DELIVERABLE_STATUS[d.status]} />
        </div>
        {d.status === "REVISION_REQUESTED" && d.reviewNote && <p className="mx-4 mb-3 rounded-md bg-warn-bg px-3 py-2 text-[0.925rem] whitespace-pre-wrap text-warn">{d.reviewNote}</p>}
        {open && <div className="border-t p-4">
          {d.description && <p className="mb-4 whitespace-pre-wrap">{d.description}</p>}
          <div className="mb-5 flex flex-wrap gap-2">
            {submit && ready && <ActionButton size="sm" action={submitDeliverable.bind(null, org, { id: d.id })} success="Sent to the client"><Send />{d.status === "PENDING" ? "Send for approval" : "Send again"}</ActionButton>}
            {manage && d.status === "IN_REVIEW" && <ReviewButtons org={org} id={d.id} onBehalf />}
            {manage && <FormDialog title="Edit deliverable" trigger={<Button size="sm" variant="ghost"><Pencil />Edit</Button>}>{(close) => <DeliverableForm org={org} id={d.id} milestones={milestones} close={close} defaults={{ projectId, title: d.title, description: d.description ?? "", milestoneId: d.milestoneId ?? "" }} />}</FormDialog>}
            {manage && d.status !== "APPROVED" && <ConfirmButton size="sm" variant="ghost" action={deleteDeliverable.bind(null, org, { id: d.id })} success="Deliverable deleted" to={here} title="Delete this deliverable?" description="Its files and comments are deleted too." confirm="Delete"><Trash2 />Delete</ConfirmButton>}
          </div>
          {children}
        </div>}
      </li>
    );
  };
  const loose = deliverables.filter((d) => !milestones.some((m) => m.id === d.milestoneId));
  return (
    <div>
      {manage && <div className="mb-5 flex flex-wrap gap-2">
        <FormDialog title="New milestone" trigger={<Button variant="outline"><Plus />Milestone</Button>}>{(close) => <MilestoneForm org={org} id={null} close={close} defaults={{ projectId, title: "", description: "", dueDate: "" }} />}</FormDialog>
        <FormDialog title="New deliverable" description="Something you hand over and the client signs off." trigger={<Button variant="outline"><Plus />Deliverable</Button>}>{(close) => <DeliverableForm org={org} id={null} milestones={milestones} close={close} defaults={{ projectId, title: "", description: "", milestoneId: milestones.find((m) => !m.completedAt)?.id ?? "" }} />}</FormDialog>
      </div>}
      {!milestones.length && !deliverables.length && <div className="panel"><Empty icon={Flag} title="No milestones yet">Break the project into stages, then attach the work the client has to approve.</Empty></div>}
      <ol>{milestones.map((m, i) => {
        const late = !m.completedAt && isPastDue(m.dueDate);
        return (
          <li key={m.id} className="relative flex gap-4 pb-8 last:pb-2">
            {i < milestones.length - 1 && <span aria-hidden className="absolute top-8 bottom-0 left-[11px] w-px bg-input" />}
            <ActionButtonOrIcon done={!!m.completedAt} manage={manage} org={org} id={m.id} title={m.title} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-3"><h3 className="text-lg font-semibold">{m.title}</h3><span className={`text-sm ${late ? "font-semibold text-bad" : "text-muted-foreground"}`}>{m.completedAt ? `Completed ${date(m.completedAt)}` : m.dueDate ? `Due ${date(m.dueDate)}` : "No date"}</span>
                {manage && <span className="ml-auto flex"><FormDialog title="Edit milestone" trigger={<Button size="icon-xs" variant="ghost" aria-label={`Edit ${m.title}`}><Pencil /></Button>}>{(close) => <MilestoneForm org={org} id={m.id} close={close} defaults={{ projectId, title: m.title, description: m.description ?? "", dueDate: inputDate(m.dueDate) }} />}</FormDialog><ConfirmButton size="icon-xs" variant="ghost" aria-label={`Delete ${m.title}`} action={deleteMilestone.bind(null, org, { id: m.id })} success="Milestone deleted" title="Delete this milestone?" description="Its tasks and deliverables stay, without a milestone." confirm="Delete"><Trash2 /></ConfirmButton></span>}</div>
              {m.description && <p className="mt-1 text-muted-foreground">{m.description}</p>}
              <ul className="mt-3 space-y-2.5">{deliverables.filter((d) => d.milestoneId === m.id).map(item)}</ul>
            </div>
          </li>
        );
      })}</ol>
      {loose.length > 0 && <section className="mt-4">{milestones.length > 0 && <h3 className="mb-3 text-lg font-semibold">Other deliverables</h3>}<ul className="space-y-2.5">{loose.map(item)}</ul></section>}
    </div>
  );
}
function ActionButtonOrIcon({ done, manage, org, id, title }: { done: boolean; manage: boolean; org: string; id: string; title: string }) {
  const Icon = done ? CheckCircle2 : Circle, icon = <Icon className={`size-6 ${done ? "text-chart-1" : "text-muted-foreground"}`} />;
  return manage ? <ActionButton variant="ghost" size="icon-xs" className="relative mt-0.5 rounded-full bg-background [&_svg]:size-6!" aria-label={done ? `Reopen ${title}` : `Complete ${title}`} action={toggleMilestone.bind(null, org, { id, done: !done })}>{icon}</ActionButton> : <span className="mt-0.5 bg-background">{icon}<span className="sr-only">{done ? "Completed" : "Open"}</span></span>;
}
