import Link from "next/link";
import { date } from "@/lib/format";
import { PROJECT_STATUS } from "@/lib/labels";
import type { portalHome } from "@/server/services/analytics";
import { Bar, Status } from "./bits";
export function PortalProjects({ org, projects }: { org: string; projects: Awaited<ReturnType<typeof portalHome>>["projects"] }) {
  return <ul className="grid gap-4 md:grid-cols-2">{projects.map((p) => { const next = p.milestones.find((m) => !m.completedAt); return <li key={p.id}><Link href={`/portal/${org}/projects/${p.id}`} className="panel flex h-full flex-col p-6 transition-colors hover:border-primary/50"><span className="flex items-start justify-between gap-3"><span className="font-display text-xl leading-snug font-semibold">{p.name}</span><Status meta={PROJECT_STATUS[p.status]} /></span><span className="mt-auto flex items-center gap-3 pt-7"><Bar value={p.progress} label={`${p.name} progress`} /><span className="font-semibold tabular-nums">{p.progress}%</span></span><span className="mt-3 text-[0.95rem] text-muted-foreground">{p.status === "COMPLETED" ? `Completed ${date(p.completedAt)}` : next ? `Next: ${next.title}${next.dueDate ? `, ${date(next.dueDate)}` : ""}` : p.deadline ? `Due ${date(p.deadline)}` : "No dates set yet"}</span></Link></li>; })}</ul>;
}
