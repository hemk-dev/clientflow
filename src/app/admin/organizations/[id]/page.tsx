import { ActivityList } from "@/components/app/activity-list";
import { displayName, Facts, PageHeader, Panel, Status } from "@/components/app/bits";
import { OrgStatusForm } from "@/components/forms/org-status-form";
import { ago, date, money } from "@/lib/format";
import { ORG_STATUS, SUBSCRIPTION_STATUS } from "@/lib/labels";
import { ROLE_LABELS } from "@/lib/permissions";
import { requireSuperAdmin } from "@/server/context";
import { orNotFound } from "@/server/page";
import { getOrganization } from "@/server/services/admin";
export const metadata = { title: "Organization" };
export default async function AdminOrg({ params }: PageProps<"/admin/organizations/[id]">) {
  await requireSuperAdmin();
  const o = await orNotFound(getOrganization((await params).id)), s = o.subscription;
  return <><PageHeader back={{ href: "/admin/organizations", label: "Organizations" }} title={o.name} meta={<Status meta={ORG_STATUS[o.status]} />} /><div className="grid gap-6 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]"><div className="min-w-0 space-y-6">
    <Panel title="People" flush><table className="tbl"><thead><tr><th>Person</th><th>Role</th><th>Last active</th></tr></thead><tbody>{o.members.map((m) => <tr key={m.id}><td><span className="font-semibold">{displayName(m.user)}</span><span className="block text-sm text-muted-foreground">{m.user.email}</span></td><td>{ROLE_LABELS[m.role]}</td><td>{m.user.lastActiveAt ? ago(m.user.lastActiveAt) : "Never"}</td></tr>)}</tbody></table></Panel>
    <Panel title="Subscription payments" flush>{o.subscriptionInvoices.length ? <table className="tbl"><tbody>{o.subscriptionInvoices.map((i) => <tr key={i.id}><td>{date(i.createdAt)}</td><td>{i.number}</td><td>{i.status}</td><td className="num">{money(i.amountCents, i.currency)}</td></tr>)}</tbody></table> : <p className="p-5 text-muted-foreground">No payments yet.</p>}</Panel><Panel title="Activity"><ActivityList items={o.activity} /></Panel></div>
    <div className="space-y-6"><Panel title="Access"><OrgStatusForm id={o.id} status={o.status} reason={o.statusReason ?? ""} /></Panel><Panel title="Details"><Facts items={[["Plan", s && `${s.plan.name}, ${SUBSCRIPTION_STATUS[s.status].label.toLowerCase()}`], ["Trial ends", s?.trialEndsAt && date(s.trialEndsAt)], ["Renews", s?.currentPeriodEnd && date(s.currentPeriodEnd)], ["Usage", `${o._count.clients} clients, ${o._count.projects} projects, ${o._count.tasks} tasks, ${o._count.invoices} invoices`], ["Address", `/app/${o.slug}`], ["Created", date(o.createdAt)]]} /></Panel></div></div></>;
}
