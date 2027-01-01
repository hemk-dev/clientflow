import { LayoutList, SquareKanban } from "lucide-react";
import Link from "next/link";
import { Empty, PageHeader, Pager, withParams } from "@/components/app/bits";
import { Board } from "@/components/app/board";
import { Filters } from "@/components/app/filters";
import { Live } from "@/components/app/live";
import { TaskTable } from "@/components/app/task-table";
import { NewTaskButton } from "@/components/forms/task-form";
import { options } from "@/lib/form-options";
import { TASK_PRIORITY, TASK_STATUS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { requireStaff } from "@/server/context";
import { projectOptions, teamOptions } from "@/server/services/options";
import { boardTasks, listTasks } from "@/server/services/tasks";

export const metadata = { title: "Tasks" };

export default async function TasksPage({ params, searchParams }: PageProps<"/app/[org]/tasks">) {
  const { org } = await params, sp = await searchParams, ctx = await requireStaff(org);
  const listView = sp.view === "list", base = `/app/${org}/tasks`;
  const [projects, team, list, board] = await Promise.all([projectOptions(ctx), teamOptions(ctx), listView ? listTasks(ctx, sp) : null, listView ? null : boardTasks(ctx, sp)]);
  const tab = (on: boolean) => cn("inline-flex h-10 items-center gap-2 px-3 text-sm font-semibold sm:h-9", on ? "bg-secondary" : "text-muted-foreground hover:text-foreground");
  return (
    <>
      <PageHeader title="Tasks" description={listView ? undefined : "Drag a card to change its status or its place in line."}>
        <div className="flex overflow-hidden rounded-md border bg-card"><Link className={tab(!listView)} aria-current={!listView || undefined} href={withParams(base, sp, { view: undefined, page: undefined, status: undefined, new: undefined })}><SquareKanban className="size-4" />Board</Link><Link className={tab(listView)} aria-current={listView || undefined} href={withParams(base, sp, { view: "list", new: undefined })}><LayoutList className="size-4" />List</Link></div>
        {ctx.can("tasks:manage") && <NewTaskButton org={org} projects={projects} team={team} openAtStart={sp.new === "1"} />}
      </PageHeader>
      <Filters search="Search tasks" filters={[
        { name: "project", label: "Any project", options: projects.map(({ value, label }) => ({ value, label })) }, { name: "assignee", label: "Anyone", options: [{ value: "me", label: "Assigned to me" }, { value: "none", label: "Nobody" }, ...team] },
        { name: "priority", label: "Any priority", options: options(TASK_PRIORITY) }, { name: "due", label: "Any due date", options: [{ value: "overdue", label: "Overdue" }, { value: "today", label: "Due today" }, { value: "week", label: "Next 7 days" }, { value: "none", label: "No date" }] },
        ...(listView ? [{ name: "status", label: "Any status", options: options(TASK_STATUS) }] : []),
      ]} />
      {board && <Board org={org} tasks={board} canMove={ctx.can("tasks:manage")} />}
      {list && <><div className="panel overflow-x-auto">{list.rows.length ? <TaskTable org={org} rows={list.rows} th={{ base, sp, sort: list.sort, dir: list.dir }} /> : <Empty icon={SquareKanban} title="No tasks match">Change the filters, or add a task.</Empty>}</div><Pager base={base} sp={sp} {...list} /></>}
      {typeof sp.project === "string" && <Live channel={`private-project-staff-${sp.project.replace(/[^a-z0-9]/gi, "")}`} />}
    </>
  );
}
