import { Building2 } from "lucide-react";
import Link from "next/link";
import { Empty, PageHeader, Pager, SortTh, Status } from "@/components/app/bits";
import { Filters } from "@/components/app/filters";
import { options } from "@/lib/form-options";
import { date } from "@/lib/format";
import { ORG_STATUS, SUBSCRIPTION_STATUS } from "@/lib/labels";
import { requireSuperAdmin } from "@/server/context";
import { listOrganizations, listPlans } from "@/server/services/admin";
export const metadata = { title: "Organizations" };
export default async function AdminOrgs({ searchParams }: PageProps<"/admin/organizations">) {
  await requireSuperAdmin();
  const sp = await searchParams, [list, plans] = await Promise.all([listOrganizations(sp), listPlans()]), base = "/admin/organizations", th = { base, sp, sort: list.sort, dir: list.dir };
  return <><PageHeader title="Organizations" /><Filters search="Search name or owner email" filters={[{ name: "status", label: "Any status", options: options(ORG_STATUS) }, { name: "plan", label: "Any plan", options: plans.map((p) => ({ value: p.key, label: p.name })) }]} /><div className="panel overflow-x-auto">{list.rows.length ? <table className="tbl rows"><thead><tr><SortTh {...th} column="name">Organization</SortTh><th>Status</th><th>Plan</th><th className="num hidden sm:table-cell">People</th><th className="num hidden md:table-cell">Clients</th><th className="num hidden md:table-cell">Projects</th><SortTh {...th} column="createdAt" className="hidden sm:table-cell">Created</SortTh></tr></thead><tbody>{list.rows.map((o) => <tr key={o.id}><td><Link href={`${base}/${o.id}`} className="font-semibold hover:underline">{o.name}</Link><span className="block text-sm text-muted-foreground">{o.members[0]?.user.email}</span></td><td><Status meta={ORG_STATUS[o.status]} /></td><td className="whitespace-nowrap">{o.subscription ? `${o.subscription.plan.name}, ${SUBSCRIPTION_STATUS[o.subscription.status].label.toLowerCase()}` : "None"}</td><td className="num hidden sm:table-cell">{o._count.members}</td><td className="num hidden md:table-cell">{o._count.clients}</td><td className="num hidden md:table-cell">{o._count.projects}</td><td className="hidden whitespace-nowrap sm:table-cell">{date(o.createdAt)}</td></tr>)}</tbody></table> : <Empty icon={Building2} title="No organizations match" />}</div><Pager base={base} sp={sp} {...list} /></>;
}
