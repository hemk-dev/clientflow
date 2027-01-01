"use client";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import type { TaskStatus } from "@/generated/prisma/enums";
import { date, hours, inputDate } from "@/lib/format";
import { TASK_STATUS } from "@/lib/labels";
import { timeSchema, type taskSchema } from "@/lib/validation";
import { addDependency, addSubtask, deleteSubtask, deleteTime, logTime, removeDependency, toggleSubtask } from "@/server/actions/workspace";
import type { Option, ProjectOption } from "@/server/services/options";
import { ActionButton, FormDialog, useAction } from "../forms/actions";
import { ServerForm, Submit, TextField, useServerForm } from "../forms/form";
import { TaskForm } from "../forms/task-form";
import { displayName, Status } from "./bits";

export function EditTask(p: { org: string; id: string; defaults: z.input<typeof taskSchema>; projects: ProjectOption[]; team: Option[] }) {
  return <FormDialog wide title="Edit task" trigger={<Button variant="outline"><Pencil />Edit</Button>}>{(close) => <TaskForm {...p} done={close} />}</FormDialog>;
}

export function Subtasks({ org, taskId, items, edit }: { org: string; taskId: string; items: { id: string; title: string; done: boolean }[]; edit: boolean }) {
  const [title, setTitle] = useState("");
  const { pending, run } = useAction();
  return (
    <div>
      <ul className="space-y-1">{items.map((s) => (
        <li key={s.id} className="group flex items-center gap-3 rounded-md py-1">
          <label className="flex min-w-0 flex-1 items-center gap-3"><input type="checkbox" checked={s.done} disabled={!edit || pending} onChange={(e) => { const done = e.target.checked; run(() => toggleSubtask(org, { id: s.id, done })); }} className="size-4.5 shrink-0 accent-(--primary)" /><span className={s.done ? "text-muted-foreground line-through" : ""}>{s.title}</span></label>
          {edit && <ActionButton action={deleteSubtask.bind(null, org, { id: s.id })} variant="ghost" size="icon-xs" aria-label={`Delete ${s.title}`}><X /></ActionButton>}
        </li>
      ))}</ul>
      {edit && <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (title.trim()) run(() => addSubtask(org, { taskId, title }), { then: () => setTitle("") }); }}>
        <input aria-label="New subtask" className="field" placeholder="Add a subtask" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} /><Button type="submit" variant="outline" size="icon" aria-label="Add subtask" disabled={pending || !title.trim()}><Plus /></Button>
      </form>}
    </div>
  );
}

type Dep = { id: string; title: string; status: TaskStatus };
export function Dependencies({ org, taskId, blockedBy, blocks, candidates, edit }: { org: string; taskId: string; blockedBy: Dep[]; blocks: Dep[]; candidates: Option[]; edit: boolean }) {
  const { pending, run } = useAction();
  const line = (d: Dep, removable: boolean) => <li key={d.id} className="flex items-center gap-2"><Link href={`/app/${org}/tasks/${d.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{d.title}</Link><Status meta={TASK_STATUS[d.status]} />{removable && <ActionButton action={removeDependency.bind(null, org, { taskId, dependsOnId: d.id })} variant="ghost" size="icon-xs" aria-label={`Remove dependency on ${d.title}`}><X /></ActionButton>}</li>;
  return (
    <div className="space-y-4">
      <div><p className="mb-2 text-sm text-muted-foreground">Waiting for</p>{blockedBy.length ? <ul className="space-y-2">{blockedBy.map((d) => line(d, edit))}</ul> : <p>Nothing</p>}
        {edit && candidates.length > 0 && <select aria-label="Add a task this one waits for" className="field mt-3" value="" disabled={pending} onChange={(e) => { const dependsOnId = e.target.value; if (dependsOnId) run(() => addDependency(org, { taskId, dependsOnId })); }}><option value="">Add a task to wait for</option>{candidates.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>}</div>
      {blocks.length > 0 && <div><p className="mb-2 text-sm text-muted-foreground">Holding up</p><ul className="space-y-2">{blocks.map((d) => line(d, false))}</ul></div>}
    </div>
  );
}

type Entry = { id: string; minutes: number; note: string | null; workedOn: Date; user: { id: string; name: string | null; email: string } | null };
export function TimeLog({ org, taskId, entries, estimate, me, manage, edit }: { org: string; taskId: string; entries: Entry[]; estimate: number; me: string; manage: boolean; edit: boolean }) {
  const router = useRouter(), total = entries.reduce((a, e) => a + e.minutes, 0);
  const state = useServerForm({ schema: timeSchema, defaults: { taskId, hours: "", workedOn: inputDate(new Date()), note: "" }, action: (v) => logTime(org, v), success: "Time logged", onDone: (_, f) => { f.reset(); router.refresh(); } });
  return (
    <div>
      <p><span className="font-display text-xl font-semibold">{hours(total)}</span>{estimate > 0 && <span className={total > estimate ? "text-bad" : "text-muted-foreground"}> of {hours(estimate)} estimated</span>}</p>
      {entries.length > 0 && <ul className="mt-3 space-y-2 text-[0.925rem]">{entries.map((e) => <li key={e.id} className="flex items-start gap-2"><span className="w-12 shrink-0 font-semibold tabular-nums">{hours(e.minutes)}</span><span className="min-w-0 flex-1 break-words">{displayName(e.user)}, {date(e.workedOn)}{e.note && <span className="block text-muted-foreground">{e.note}</span>}</span>{(e.user?.id === me || manage) && <ActionButton action={deleteTime.bind(null, org, { id: e.id })} variant="ghost" size="icon-xs" aria-label="Delete time entry"><Trash2 /></ActionButton>}</li>)}</ul>}
      {edit && <ServerForm state={state} className="mt-4 space-y-3 border-t pt-4"><div className="grid grid-cols-[5.5rem_1fr] gap-3"><TextField name="hours" label="Hours" inputMode="decimal" placeholder="1.5" /><TextField name="workedOn" label="Date" type="date" /></div><TextField name="note" label="Note" hideLabel placeholder="What you worked on (optional)" /><Submit size="sm" variant="outline"><Check />Log time</Submit></ServerForm>}
    </div>
  );
}
