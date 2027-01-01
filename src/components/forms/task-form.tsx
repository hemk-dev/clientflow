"use client";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useWatch } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { options } from "@/lib/form-options";
import { TASK_PRIORITY, TASK_STATUS } from "@/lib/labels";
import { taskSchema } from "@/lib/validation";
import { createTask, updateTask } from "@/server/actions/workspace";
import type { Option, ProjectOption } from "@/server/services/options";
import { AreaField, CheckField, SelectField, ServerForm, Submit, TextField, useServerForm } from "./form";

type Values = z.input<typeof taskSchema>;
const blank: Values = { projectId: "", title: "", description: "", status: "TODO", priority: "MEDIUM", assigneeId: "", milestoneId: "", dueDate: "", estimateHours: "", shared: false };

export function TaskForm({ org, id, defaults, projects, team, done }: { org: string; id?: string; defaults?: Partial<Values>; projects: ProjectOption[]; team: Option[]; done: () => void }) {
  const state = useServerForm({ schema: taskSchema, defaults: { ...blank, ...defaults }, action: (v) => (id ? updateTask(org, { id, values: v }) : createTask(org, v)), success: id ? "Changes saved" : "Task added", onDone: done });
  const projectId = useWatch({ control: state.form.control, name: "projectId" });
  const milestones = projects.find((p) => p.value === projectId)?.milestones ?? [];
  return (
    <ServerForm state={state}>
      <TextField name="title" label="Task" autoFocus={!id} autoComplete="off" />
      <div className="grid gap-4 sm:grid-cols-2">
        {!id && <SelectField name="projectId" label="Project" className="sm:col-span-2" options={[{ value: "", label: "Choose a project" }, ...projects]} />}
        <SelectField name="assigneeId" label="Assigned to" options={[{ value: "", label: "Nobody" }, ...team]} />
        <TextField name="dueDate" label="Due date" type="date" />
        <SelectField name="priority" label="Priority" options={options(TASK_PRIORITY)} />
        <SelectField name="status" label="Status" options={options(TASK_STATUS)} />
        <TextField name="estimateHours" label="Estimate (hours)" inputMode="decimal" />
        {milestones.length > 0 && <SelectField name="milestoneId" label="Milestone" options={[{ value: "", label: "None" }, ...milestones]} />}
      </div>
      <AreaField name="description" label="Description" />
      <CheckField name="shared" label="Show this task in the client portal" hint="The client sees the task, its files and shared comments." />
      <Submit>{id ? "Save changes" : "Add task"}</Submit>
    </ServerForm>
  );
}

export function NewTaskButton({ org, projects, team, projectId, openAtStart = false, variant }: { org: string; projects: ProjectOption[]; team: Option[]; projectId?: string; openAtStart?: boolean; variant?: "outline" }) {
  const [open, setOpen] = useState(openAtStart), router = useRouter();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant={variant}><Plus />New task</Button></DialogTrigger>
      <DialogContent aria-describedby={undefined} className="sm:max-w-xl"><DialogHeader className="text-left"><DialogTitle>New task</DialogTitle></DialogHeader>
        <TaskForm org={org} projects={projects} team={team} defaults={{ projectId: projectId ?? (projects.length === 1 ? projects[0].value : "") }} done={() => { setOpen(false); router.refresh(); }} />
      </DialogContent>
    </Dialog>
  );
}
