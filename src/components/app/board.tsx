"use client";
import { closestCorners, DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, TouchSensor, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragOverEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ListChecks, Lock, MessageSquare } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { TaskStatus } from "@/generated/prisma/enums";
import { date, isPastDue } from "@/lib/format";
import { TASK_PRIORITY, TASK_STATUS, TASK_STATUSES } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { moveTask } from "@/server/actions/workspace";
import { useAction } from "../forms/actions";
import { Face, Status } from "./bits";

export type BoardTask = {
  id: string; title: string; status: TaskStatus; priority: keyof typeof TASK_PRIORITY; dueDate: Date | null;
  assignee: { name: string | null; email: string; image: string | null } | null; project: { name: string }; subtasks: { done: boolean }[]; _count: { comments: number; blockedBy: number };
};

function Card({ task, org, showProject, className }: { task: BoardTask; org: string; showProject: boolean; className?: string }) {
  const late = task.status !== "COMPLETED" && isPastDue(task.dueDate), done = task.subtasks.filter((s) => s.done).length;
  return (
    <article className={cn("rounded-lg border bg-card p-3.5", className)}>
      {/* The drag layer covers the card. The title stays a real link, for a new tab and for screen readers. */}
      <Link href={`/app/${org}/tasks/${task.id}`} draggable={false} className={cn("leading-snug font-medium break-words hover:underline", task.status === "COMPLETED" && "text-muted-foreground")}>{task.title}</Link>
      {showProject && <p className="mt-1 truncate text-sm text-muted-foreground">{task.project.name}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
        {task.priority !== "MEDIUM" && <Status meta={TASK_PRIORITY[task.priority]} />}
        {task.dueDate && <span className={late ? "font-semibold text-bad" : ""}>{late && <span className="sr-only">Overdue, </span>}{date(task.dueDate).replace(/, \d+$/, "")}</span>}
        {task.subtasks.length > 0 && <span className="inline-flex items-center gap-1" aria-label={`${done} of ${task.subtasks.length} subtasks done`}><ListChecks className="size-3.5" />{done}/{task.subtasks.length}</span>}
        {task._count.comments > 0 && <span className="inline-flex items-center gap-1" aria-label={`${task._count.comments} comments`}><MessageSquare className="size-3.5" />{task._count.comments}</span>}
        {task._count.blockedBy > 0 && task.status !== "COMPLETED" && <span className="inline-flex items-center gap-1 text-warn"><Lock className="size-3.5" />Blocked</span>}
        {task.assignee && <Face person={task.assignee} size={24} className="ml-auto" />}
      </div>
    </article>
  );
}

function Draggable({ task, disabled, ...p }: { task: BoardTask; org: string; showProject: boolean; disabled: boolean }) {
  const { setNodeRef, transform, transition, isDragging, attributes, listeners } = useSortable({ id: task.id, disabled });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn("rounded-lg select-none", !disabled && "cursor-grab", isDragging && "opacity-35")} {...attributes} {...listeners} role="group" aria-roledescription={disabled ? undefined : "draggable task"}>
      <Card task={task} {...p} />
    </li>
  );
}

function Column({ status, tasks, children }: { status: TaskStatus; tasks: BoardTask[]; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section aria-label={TASK_STATUS[status].label} className="flex w-[82vw] max-w-80 shrink-0 snap-start flex-col lg:w-auto lg:max-w-none lg:shrink">
      <h2 className="mb-3 flex items-baseline gap-2 px-1 font-sans text-[0.95rem] font-semibold tracking-normal">{TASK_STATUS[status].label}<span className="text-sm font-medium text-muted-foreground">{tasks.length}</span></h2>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className={cn("min-h-40 flex-1 space-y-2.5 rounded-xl p-2 transition-colors", isOver ? "bg-good-bg" : "bg-neutral-bg/70")}>{children}{!tasks.length && <li className="px-2 py-8 text-center text-sm text-muted-foreground">Nothing here</li>}</ul>
      </SortableContext>
    </section>
  );
}

const collide: CollisionDetection = (a) => { const hit = pointerWithin(a); return hit.length ? closestCorners({ ...a, droppableContainers: a.droppableContainers.filter((c) => hit.some((h) => h.id === c.id)) }) : closestCorners(a); };

export function Board({ org, tasks: fromServer, canMove, showProject = true }: { org: string; tasks: BoardTask[]; canMove: boolean; showProject?: boolean }) {
  const [tasks, setTasks] = useState(fromServer), [seen, setSeen] = useState(fromServer), [active, setActive] = useState<string | null>(null);
  const { run } = useAction();
  // New server data replaces the local order, but never in the middle of a drag.
  if (seen !== fromServer && !active) { setSeen(fromServer); setTasks(fromServer); }
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Hold to drag on touch screens, so a swipe still scrolls.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const statusOf = (id: string) => (TASK_STATUSES.includes(id as TaskStatus) ? (id as TaskStatus) : tasks.find((t) => t.id === id)?.status);

  const place = (e: DragOverEvent | DragEndEvent) => {
    const id = String(e.active.id), over = e.over && String(e.over.id);
    if (!over || over === id) return tasks;
    const to = statusOf(over), from = tasks.find((t) => t.id === id);
    if (!to || !from) return tasks;
    const rest = tasks.filter((t) => t.id !== id), moved = { ...from, status: to };
    if (over === to) {
      // Over the empty part of a column: keep the place if already there, otherwise go to the end.
      return from.status === to ? tasks : [...rest, moved];
    }
    const i = rest.findIndex((t) => t.id === over), was = tasks.findIndex((t) => t.id === id), target = tasks.findIndex((t) => t.id === over);
    const below = from.status === to ? was < target : !!e.active.rect.current.translated && e.active.rect.current.translated.top > e.over!.rect.top + e.over!.rect.height / 2;
    return [...rest.slice(0, i + (below ? 1 : 0)), moved, ...rest.slice(i + (below ? 1 : 0))];
  };
  const onOver = (e: DragOverEvent) => { if (e.over && statusOf(String(e.over.id)) !== statusOf(String(e.active.id))) setTasks(place(e)); };
  const onEnd = (e: DragEndEvent) => {
    const id = String(e.active.id), next = e.over ? place(e) : fromServer;
    setActive(null); setTasks(next);
    const status = next.find((t) => t.id === id)!.status, column = next.filter((t) => t.status === status), i = column.findIndex((t) => t.id === id);
    const beforeId = column[i - 1]?.id ?? null, afterId = column[i + 1]?.id ?? null;
    const old = fromServer.filter((t) => t.status === status), j = old.findIndex((t) => t.id === id);
    if (j >= 0 && (old[j - 1]?.id ?? null) === beforeId && (old[j + 1]?.id ?? null) === afterId) return;
    run(() => moveTask(org, { id, status, beforeId, afterId }), { failed: () => setTasks(fromServer) });
  };
  const dragged = tasks.find((t) => t.id === active);
  return (
    <DndContext id="board" sensors={sensors} collisionDetection={collide} onDragStart={(e) => setActive(String(e.active.id))} onDragOver={onOver} onDragEnd={onEnd} onDragCancel={() => { setActive(null); setTasks(fromServer); }}>
      <div className="-mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
        {TASK_STATUSES.map((s) => { const list = tasks.filter((t) => t.status === s); return <Column key={s} status={s} tasks={list}>{list.map((t) => <Draggable key={t.id} task={t} org={org} showProject={showProject} disabled={!canMove} />)}</Column>; })}
      </div>
      <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }}>{dragged && <Card task={dragged} org={org} showProject={showProject} className="rotate-1 cursor-grabbing border-primary/40 shadow-xl" />}</DragOverlay>
    </DndContext>
  );
}
