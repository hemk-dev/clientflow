import { Download } from "lucide-react";
import Link from "next/link";
import { Bar, Figure, Figures, PageHeader, Panel } from "@/components/app/bits";
import { YearPicker } from "@/components/app/year-picker";
import { BarsChart } from "@/components/charts/money-chart";
import { Button } from "@/components/ui/button";
import { hours, money, percent } from "@/lib/format";
import { PROJECT_STATUS } from "@/lib/labels";
import { requireStaff } from "@/server/context";
import { reports } from "@/server/services/analytics";

export const metadata = { title: "Reports" };
export default async function ReportsPage({ params, searchParams }: PageProps<"/app/[org]/reports">) {
  const { org } = await params, ctx = await requireStaff(org, "reports:read"), asked = Number((await searchParams).year);
  const r = await reports(ctx, asked >= 2000 && asked <= 2100 ? asked : new Date().getUTCFullYear());
  const cur = ctx.org.currency, cash = (c: number) => money(c, cur), short = (c: number) => money(c, cur, { compact: true }), net = r.totals.received - r.totals.cost;
  const quiet = !r.months.some((m) => m.received || m.cost), ended = r.year < new Date().getUTCFullYear();
  // A running year is not compared in percent with a full one.
  const change = ended && r.previous.received > 0 ? Math.round(((r.totals.received - r.previous.received) / r.previous.received) * 100) : null, projects = Object.values(r.statuses).reduce<number>((a, n) => a + (n ?? 0), 0), top = r.clients[0]?.cents ?? 0;
  const csv = (name: string, label = "CSV") => <Button asChild variant="ghost" size="sm"><a href={`/api/orgs/${org}/reports/${name}?year=${r.year}`} download><Download />{label}</a></Button>;
  return (
    <>
      <PageHeader title="Reports" description="Received means money that arrived, after refunds. Cost is logged time at each person's hourly cost."><YearPicker years={r.years} year={r.year} />{csv("yearly", "All years")}{csv("invoices", "Invoices")}</PageHeader>
      <Figures>
        <Figure label={`Received in ${r.year}`} value={short(r.totals.received)} note={change === null ? `${short(r.previous.received)} in ${r.year - 1}` : `${change >= 0 ? "Up" : "Down"} ${Math.abs(change)}% on ${r.year - 1}`} />
        <Figure label="Invoiced" value={short(r.totals.invoiced)} note={`In ${r.year}, tax included`} /><Figure label="Net of labour" value={short(net)} note={r.totals.received > 0 ? `${percent(net, r.totals.received)}% of received` : "No revenue yet"} />
        <Figure label="Overdue now" value={short(r.owed.overdueCents)} note={`${r.owed.overdueCount} ${r.owed.overdueCount === 1 ? "invoice" : "invoices"}, ${short(r.owed.openCents)} open in total`} alert={r.owed.overdueCents > 0} />
      </Figures>
      <div className="space-y-6">
        <Panel title="Month by month" action={csv("monthly")}>
          {quiet ? <p className="text-muted-foreground">No payments or logged time in {r.year} yet. Choose another year above to look back.</p> : <BarsChart data={r.months.map((m) => ({ label: m.label, received: m.received, cost: m.cost }))} currency={cur} series={[{ key: "received", label: "Received", color: "var(--chart-1)" }, { key: "cost", label: "Labour cost", color: "var(--chart-2)" }]} summary={`Money received and labour cost by month in ${r.year}. The table below has the exact figures.`} />}
          <details className="mt-4 border-t pt-4"><summary className="link w-fit text-sm">Show the figures</summary><div className="mt-3 overflow-x-auto"><table className="tbl"><thead><tr><th>Month</th><th className="num">Invoiced</th><th className="num">Received</th><th className="num">Labour cost</th><th className="num">Net</th></tr></thead><tbody>{r.months.map((m) => <tr key={m.key}><td>{m.label}</td><td className="num">{cash(m.invoiced)}</td><td className="num">{cash(m.received)}</td><td className="num">{cash(m.cost)}</td><td className="num">{cash(m.received - m.cost)}</td></tr>)}<tr className="font-semibold"><td>Total</td><td className="num">{cash(r.totals.invoiced)}</td><td className="num">{cash(r.totals.received)}</td><td className="num">{cash(r.totals.cost)}</td><td className="num">{cash(net)}</td></tr></tbody></table></div></details>
        </Panel>
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Top clients" >{r.clients.length ? <ul className="space-y-4">{r.clients.map((c) => <li key={c.id}><div className="mb-1.5 flex justify-between gap-3"><Link href={`/app/${org}/clients/${c.id}`} className="truncate font-medium hover:underline">{c.name}</Link><span className="font-semibold tabular-nums">{cash(c.cents)}</span></div><Bar value={percent(c.cents, top)} label={`${c.name}, share of the top client`} /></li>)}</ul> : <p className="text-muted-foreground">No payments in {r.year}.</p>}</Panel>
          <Panel title="Projects by status">{projects ? <><ul className="space-y-4">{(Object.keys(PROJECT_STATUS) as (keyof typeof PROJECT_STATUS)[]).map((s) => <li key={s}><div className="mb-1.5 flex justify-between"><Link href={`/app/${org}/projects?status=${s}`} className="font-medium hover:underline">{PROJECT_STATUS[s].label}</Link><span className="tabular-nums">{r.statuses[s] ?? 0}</span></div><Bar value={percent(r.statuses[s] ?? 0, projects)} label={`${PROJECT_STATUS[s].label} projects`} /></li>)}</ul><p className="mt-5 border-t pt-4 text-muted-foreground">{percent(r.statuses.COMPLETED ?? 0, projects)}% completed. {r.late ? `${r.late} past the deadline.` : "None past the deadline."}</p></> : <p className="text-muted-foreground">No projects yet.</p>}</Panel>
        </div>
        <Panel title="Project profit, all time" flush action={csv("projects")}>{r.profit.length ? <table className="tbl rows"><thead><tr><th>Project</th><th className="num hidden md:table-cell">Budget</th><th className="num">Billed</th><th className="num hidden sm:table-cell">Hours</th><th className="num hidden sm:table-cell">Cost</th><th className="num">Profit</th><th className="num">Margin</th></tr></thead><tbody>{r.profit.slice(0, 15).map((p) => <tr key={p.id}><td className="max-w-64"><Link href={`/app/${org}/projects/${p.id}`} className="block truncate font-semibold hover:underline">{p.name}</Link><span className="block truncate text-sm text-muted-foreground">{p.client}</span></td><td className="num hidden md:table-cell">{p.budget ? cash(p.budget) : "—"}</td><td className="num">{cash(p.billed)}</td><td className="num hidden sm:table-cell">{hours(p.minutes)}</td><td className="num hidden sm:table-cell">{cash(p.cost)}</td><td className={`num font-semibold ${p.profit < 0 ? "text-bad" : ""}`}>{cash(p.profit)}</td><td className="num">{p.margin === null ? "—" : `${p.margin}%`}</td></tr>)}</tbody></table> : <p className="p-5 text-muted-foreground">No projects yet.</p>}</Panel>
        <Panel title={`Team in ${r.year}`} flush action={csv("team")}><table className="tbl"><thead><tr><th>Person</th><th className="num">Completed</th><th className="num">On time</th><th className="num">Logged</th><th className="num hidden sm:table-cell">Open now</th><th className="num hidden sm:table-cell">Workload</th></tr></thead><tbody>{r.team.map((t) => <tr key={t.memberId}><td className="font-semibold">{t.name}</td><td className="num">{t.completed}</td><td className="num">{t.onTime === null ? "—" : `${t.onTime}%`}</td><td className="num">{hours(t.loggedMinutes)}</td><td className="num hidden sm:table-cell">{t.openTasks}</td><td className="num hidden sm:table-cell">{t.load}%</td></tr>)}</tbody></table></Panel>
      </div>
    </>
  );
}
