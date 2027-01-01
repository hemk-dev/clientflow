import { Users } from "lucide-react";
import Link from "next/link";
import { displayName, Empty, Face, PageHeader, Pager, SortTh, Status } from "@/components/app/bits";
import { Filters } from "@/components/app/filters";
import { ConfirmButton } from "@/components/forms/actions";
import { ago, date } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/permissions";
import { setUserDisabled } from "@/server/actions/admin";
import { requireSuperAdmin } from "@/server/context";
import { listUsers } from "@/server/services/admin";
export const metadata = { title: "Users" };
export default async function AdminUsers({ searchParams }: PageProps<"/admin/users">) {
  const me = await requireSuperAdmin(), sp = await searchParams, list = await listUsers(sp), th = { base: "/admin/users", sp, sort: list.sort, dir: list.dir };
  return <><PageHeader title="Users" /><Filters search="Search name or email" /><div className="panel overflow-x-auto">{list.rows.length ? <table className="tbl rows"><thead><tr><SortTh {...th} column="name">Person</SortTh><th className="hidden md:table-cell">Organizations</th><th>Status</th><SortTh {...th} column="lastActiveAt" className="hidden sm:table-cell">Last active</SortTh><SortTh {...th} column="createdAt" className="hidden lg:table-cell">Joined</SortTh><th /></tr></thead><tbody>{list.rows.map((u) => <tr key={u.id}><td><span className="flex items-center gap-3"><Face person={u} /><span><span className="block font-semibold">{displayName(u)}</span><span className="block text-sm text-muted-foreground">{u.email}</span></span></span></td><td className="hidden md:table-cell">{u.memberships.map((m) => <span key={m.organization.id} className="block text-sm"><Link className="hover:underline" href={`/admin/organizations/${m.organization.id}`}>{m.organization.name}</Link>, {ROLE_LABELS[m.role].toLowerCase()}</span>)}</td><td><Status meta={u.disabledAt ? { label: "Disabled", tone: "bad" } : u.isSuperAdmin ? { label: "Platform admin", tone: "accent" } : u.emailVerified ? { label: "Active", tone: "good" } : { label: "Email not confirmed", tone: "warn" }} /></td><td className="hidden whitespace-nowrap sm:table-cell">{u.lastActiveAt ? ago(u.lastActiveAt) : "Never"}</td><td className="hidden whitespace-nowrap lg:table-cell">{date(u.createdAt)}</td><td className="num">{u.id !== me.id && <ConfirmButton variant="ghost" size="sm" safe={!!u.disabledAt} action={setUserDisabled.bind(null, { id: u.id, disabled: !u.disabledAt })} success={u.disabledAt ? "Account enabled" : "Account disabled"} title={`${u.disabledAt ? "Enable" : "Disable"} ${u.email}?`} description={u.disabledAt ? "They can sign in again." : "They are signed out everywhere and cannot sign back in."} confirm={u.disabledAt ? "Enable account" : "Disable account"}>{u.disabledAt ? "Enable" : "Disable"}</ConfirmButton>}</td></tr>)}</tbody></table> : <Empty icon={Users} title="No users match" />}</div><Pager base="/admin/users" sp={sp} {...list} /></>;
}
