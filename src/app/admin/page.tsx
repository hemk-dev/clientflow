import Link from "next/link";
import { ActivityList } from "@/components/app/activity-list";
import { Bar, Figure, Figures, PageHeader, Panel } from "@/components/app/bits";
import { BarsChart } from "@/components/charts/money-chart";
import { money, percent } from "@/lib/format";
import { requireSuperAdmin } from "@/server/context";
import { platformOverview } from "@/server/services/admin";
export default async function AdminHome() {
  await requireSuperAdmin();
  const d = await platformOverview(), revenue = d.months.reduce((a, m) => a + m.revenue, 0);
  return (
    <><PageHeader title="Platform overview" description="Every organization on ClientFlow." />
      <Figures><Figure label="Monthly recurring revenue" value={money(d.mrr, "USD", { compact: true })} note={`${d.paying} paying, ${d.trialing} on trial`} /><Figure label="Organizations" value={d.orgs} href="/admin/organizations" note={`${d.newOrgs} new in 30 days`} /><Figure label="Users" value={d.users} href="/admin/users" note={`${d.active} active in 30 days`} /><Figure label="Suspended or closed" value={d.suspended} href="/admin/organizations?status=SUSPENDED" note={`${d.projects} live projects`} /></Figures>
      <div className="grid gap-6 lg:grid-cols-2"><Panel title="New organizations"><BarsChart data={d.months.map((m) => ({ label: m.label, signups: m.signups }))} series={[{ key: "signups", label: "New organizations", color: "var(--chart-3)" }]} summary="New organizations per month over the last 12 months" /></Panel>
        <Panel title="Subscription revenue">{revenue ? <BarsChart data={d.months.map((m) => ({ label: m.label, revenue: m.revenue }))} currency="USD" series={[{ key: "revenue", label: "Paid to ClientFlow", color: "var(--chart-1)" }]} summary="Subscription payments per month over the last 12 months" /> : <p className="text-muted-foreground">Payments from subscribers will be charted here month by month.</p>}</Panel>
        <Panel title="Organizations by plan"><ul className="space-y-4">{d.byPlan.map((p) => <li key={p.name}><div className="mb-1.5 flex justify-between"><span>{p.name}</span><span className="tabular-nums">{p.count}</span></div><Bar value={percent(p.count, d.orgs)} label={p.name} /></li>)}</ul></Panel>
        <Panel title="Latest activity" action={<Link href="/admin/audit" className="link text-sm">Audit log</Link>}><ActivityList items={d.recent} /></Panel></div></>
  );
}
