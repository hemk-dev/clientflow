import { Building2, CircleCheckBig, FolderPlus, Plus } from "lucide-react";
import Link from "next/link";
import { ActivityList } from "@/components/app/activity-list";
import { Bar, Empty, Figure, Figures, PageHeader, Panel, Status } from "@/components/app/bits";
import { BarsChart } from "@/components/charts/money-chart";
import { Button } from "@/components/ui/button";
import { date, isPastDue, money } from "@/lib/format";
import { DELIVERABLE_STATUS, PROJECT_STATUS, TASK_PRIORITY } from "@/lib/labels";
import { requireStaff } from "@/server/context";
import { dashboard } from "@/server/services/analytics";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({ params }: PageProps<"/app/[org]">) {
  const { org } = await params;
  const ctx = await requireStaff(org);
  const d = await dashboard(ctx);
  const base = `/app/${org}`, cur = ctx.org.currency;
  const received = d.months?.reduce((a, m) => a + m.received, 0) ?? 0, thisMonth = d.months?.at(-1);
  const fresh = d.clients === 0 && !d.projects.length && ctx.can("clients:manage");

  return (
    <>
      <PageHeader title={`Hello, ${ctx.user.name?.split(" ")[0] ?? "there"}`} description={d.overdueTasks ? `${d.overdueTasks} ${d.overdueTasks === 1 ? "task is" : "tasks are"} past the due date.` : "Nothing is overdue."}>
        {ctx.can("tasks:manage") && <Button asChild variant="outline"><Link href={`${base}/tasks?new=1`}><Plus />New task</Link></Button>}
        {ctx.can("projects:manage") && <Button asChild><Link href={`${base}/projects/new`}><FolderPlus />New project</Link></Button>}
      </PageHeader>

      {fresh && (
        <section className="panel mb-6 grid gap-6 border-primary/30 p-6 sm:grid-cols-[1fr_auto] sm:items-center">
          <div><h2 className="text-lg font-semibold">Start with your first client</h2><p className="mt-1 max-w-xl text-muted-foreground">Projects, files and invoices all hang off a client. Add one, create a project for them, then invite them to their portal.</p></div>
          <Button asChild><Link href={`${base}/clients/new`}><Building2 />Add a client</Link></Button>
        </section>
      )}

      <Figures>
        {d.clients !== null && <Figure label="Clients" value={d.clients} href={`${base}/clients`} note="Not archived" />}
        <Figure label="Active projects" value={d.activeProjects} href={`${base}/projects?status=ACTIVE`} note={`${d.allOpen} open tasks`} />
        {thisMonth && <Figure label={`Received in ${thisMonth.label}`} value={money(thisMonth.received, cur, { compact: true })} note={`${money(received, cur, { compact: true })} in 12 months`} />}
        {d.money && <Figure label="Outstanding" value={money(d.money.openCents, cur, { compact: true })} href={`${base}/invoices${d.money.overdueCount ? "?status=OVERDUE" : "?status=SENT"}`} alert={d.money.overdueCount > 0} note={d.money.overdueCount ? `${money(d.money.overdueCents, cur, { compact: true })} overdue` : `${d.money.openCount} open invoices`} />}
      </Figures>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel title="My tasks" flush action={<Link href={`${base}/tasks?view=list&assignee=me`} className="link text-sm">See all</Link>}>
            {d.myTasks.length ? (
              <ul className="divide-y">{d.myTasks.map((t) => (
                <li key={t.id}><Link href={`${base}/tasks/${t.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-muted/50">
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{t.title}</span><span className="block truncate text-sm text-muted-foreground">{t.project.name}</span></span>
                  {(t.priority === "HIGH" || t.priority === "URGENT") && <Status meta={TASK_PRIORITY[t.priority]} />}
                  <span className={`shrink-0 text-sm tabular-nums ${isPastDue(t.dueDate) ? "font-semibold text-bad" : "text-muted-foreground"}`}>{t.dueDate ? date(t.dueDate).replace(/, \d+$/, "") : "No date"}</span>
                </Link></li>
              ))}</ul>
            ) : <Empty icon={CircleCheckBig} title="No tasks assigned to you">New assignments show up here.</Empty>}
          </Panel>

          {d.months && (
            <Panel title="Revenue received" action={ctx.can("reports:read") && <Link href={`${base}/reports`} className="link text-sm">Full report</Link>}>
              {received > 0 ? <BarsChart data={d.months.map((m) => ({ label: m.label, received: m.received }))} series={[{ key: "received", label: "Received", color: "var(--chart-1)" }]} currency={cur} summary={`Revenue received over 12 months, ${money(received, cur)} in total`} />
                : <p className="text-muted-foreground">Payments you record or collect online will be charted here month by month.</p>}
            </Panel>
          )}

          <Panel title="Projects in motion" flush action={<Link href={`${base}/projects`} className="link text-sm">See all</Link>}>
            {d.projects.length ? <ul className="divide-y">{d.projects.map((p) => (
              <li key={p.id}><Link href={`${base}/projects/${p.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-5 py-3.5 hover:bg-muted/50 sm:grid-cols-[minmax(0,1fr)_9rem_6.5rem]">
                <span className="min-w-0"><span className="block truncate font-medium">{p.name}</span><span className="block truncate text-sm text-muted-foreground">{p.client.companyName ?? p.client.name}</span></span>
                <span className="order-last col-span-2 flex items-center gap-2.5 sm:order-none sm:col-span-1"><Bar value={p.progress} label={`${p.name} progress`} /><span className="w-9 text-right text-sm tabular-nums">{p.progress}%</span></span>
                <span className="text-right"><Status meta={PROJECT_STATUS[p.status]} /></span>
              </Link></li>
            ))}</ul> : <p className="p-5 text-muted-foreground">No projects are planned or active.</p>}
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          {d.reviews.length > 0 && (
            <Panel title="Client approvals" flush><ul className="divide-y">{d.reviews.map((r) => (
              <li key={r.id}><Link href={`${base}/projects/${r.project.id}?tab=milestones&deliverable=${r.id}`} className="block px-5 py-3 hover:bg-muted/50"><span className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{r.title}</span><Status meta={DELIVERABLE_STATUS[r.status]} /></span><span className="text-sm text-muted-foreground">{r.project.name}</span></Link></li>
            ))}</ul></Panel>
          )}
          <Panel title="Recent activity"><ActivityList items={d.activity} /></Panel>
        </div>
      </div>
    </>
  );
}
