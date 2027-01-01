import { FolderKanban, FolderPlus } from "lucide-react";
import Link from "next/link";
import { Bar, Empty, Faces, PageHeader, Pager, Status } from "@/components/app/bits";
import { Filters } from "@/components/app/filters";
import { Button } from "@/components/ui/button";
import { options } from "@/lib/form-options";
import { date, isPastDue } from "@/lib/format";
import { PROJECT_STATUS } from "@/lib/labels";
import { requireStaff } from "@/server/context";
import { clientOptions } from "@/server/services/options";
import { listProjects } from "@/server/services/projects";

export const metadata = { title: "Projects" };

export default async function ProjectsPage({ params, searchParams }: PageProps<"/app/[org]/projects">) {
  const { org } = await params, sp = await searchParams, ctx = await requireStaff(org);
  const [list, clients] = await Promise.all([listProjects(ctx, sp), ctx.can("clients:read") ? clientOptions(ctx) : []]);
  const base = `/app/${org}/projects`, add = ctx.can("projects:manage") && <Button asChild><Link href={`${base}/new`}><FolderPlus />New project</Link></Button>;
  return (
    <>
      <PageHeader title="Projects" description={ctx.can("projects:read_all") ? "Everything the team is working on." : "The projects you are assigned to."}>{add}</PageHeader>
      <Filters search="Search projects" filters={[{ name: "status", label: "Any status", options: options(PROJECT_STATUS) }, ...(clients.length ? [{ name: "client", label: "Any client", options: clients }] : []), { name: "sort", label: "Newest first", options: [{ value: "deadline", label: "By deadline" }, { value: "name", label: "By name" }, { value: "budgetCents", label: "By budget" }] }, { name: "archived", label: "Not archived", options: [{ value: "1", label: "Archived" }] }]} />
      {list.rows.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{list.rows.map((p) => (
          <li key={p.id}>
            <Link href={`${base}/${p.id}`} className="panel flex h-full flex-col p-5 transition-colors hover:border-primary/50">
              <span className="flex items-start justify-between gap-3"><span className="min-w-0"><span className="line-clamp-2 font-display text-lg leading-snug font-semibold">{p.name}</span><span className="mt-0.5 block truncate text-sm text-muted-foreground">{p.client.companyName ?? p.client.name}</span></span><Status meta={PROJECT_STATUS[p.status]} /></span>
              <span className="mt-auto pt-6"><span className="mb-2 flex justify-between text-sm"><span className="text-muted-foreground">{p.tasks.filter((t) => t.status === "COMPLETED").length} of {p.tasks.length} tasks</span><span className="font-semibold tabular-nums">{p.progress}%</span></span><Bar value={p.progress} label={`${p.name} progress`} /></span>
              <span className="mt-4 flex items-center justify-between"><Faces people={p.members.map((m) => m.user)} /><span className={`text-sm ${p.status !== "COMPLETED" && isPastDue(p.deadline) ? "font-semibold text-bad" : "text-muted-foreground"}`}>{p.deadline ? `Due ${date(p.deadline)}` : "No deadline"}</span></span>
            </Link>
          </li>
        ))}</ul>
      ) : <div className="panel">{list.filtered ? <Empty icon={FolderKanban} title="No projects match">Try a different search, or clear the filters.</Empty> : <Empty icon={FolderKanban} title="No projects yet" action={add}>{ctx.can("projects:manage") ? "Create one to plan milestones, assign tasks and share progress with the client." : "A manager needs to add you to a project first."}</Empty>}</div>}
      <Pager base={base} sp={sp} {...list} />
    </>
  );
}
