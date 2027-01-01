import Link from "next/link";
import { date, isPastDue } from "@/lib/format";
import { TASK_PRIORITY, TASK_STATUS } from "@/lib/labels";
import type { TaskCard } from "@/server/services/tasks";
import { displayName, Face, SortTh, Status } from "./bits";

export function TaskTable({ org, rows, th }: { org: string; rows: TaskCard[]; th: Omit<React.ComponentProps<typeof SortTh>, "column" | "children"> }) {
  return (
    <table className="tbl rows">
      <thead><tr><SortTh {...th} column="title">Task</SortTh><SortTh {...th} column="status">Status</SortTh><SortTh {...th} column="priority" className="hidden sm:table-cell">Priority</SortTh><th className="hidden md:table-cell">Assigned to</th><SortTh {...th} column="dueDate">Due</SortTh></tr></thead>
      <tbody>{rows.map((t) => (
        <tr key={t.id}>
          <td className="max-w-80"><Link href={`/app/${org}/tasks/${t.id}`} className="block truncate font-semibold hover:underline">{t.title}</Link><span className="block truncate text-sm text-muted-foreground">{t.project.name}</span></td>
          <td><Status meta={TASK_STATUS[t.status]} /></td>
          <td className="hidden sm:table-cell"><Status meta={TASK_PRIORITY[t.priority]} /></td>
          <td className="hidden md:table-cell">{t.assignee ? <span className="flex items-center gap-2"><Face person={t.assignee} size={24} />{displayName(t.assignee)}</span> : <span className="text-muted-foreground">Nobody</span>}</td>
          <td className={`whitespace-nowrap ${t.status !== "COMPLETED" && isPastDue(t.dueDate) ? "font-semibold text-bad" : ""}`}>{date(t.dueDate)}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}
