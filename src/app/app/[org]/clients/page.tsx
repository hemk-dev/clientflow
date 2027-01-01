import { Building2, Plus } from "lucide-react";
import Link from "next/link";
import { Empty, Face, PageHeader, Pager, SortTh, Status, displayName } from "@/components/app/bits";
import { Filters } from "@/components/app/filters";
import { options } from "@/lib/form-options";
import { Button } from "@/components/ui/button";
import { date } from "@/lib/format";
import { CLIENT_STATUS } from "@/lib/labels";
import { requireStaff } from "@/server/context";
import { listClients } from "@/server/services/clients";
import { teamOptions } from "@/server/services/options";

export const metadata = { title: "Clients" };

export default async function ClientsPage({ params, searchParams }: PageProps<"/app/[org]/clients">) {
  const { org } = await params, sp = await searchParams;
  const ctx = await requireStaff(org, "clients:read");
  const [list, team] = await Promise.all([listClients(ctx, sp), teamOptions(ctx)]);
  const base = `/app/${org}/clients`, th = { base, sp, sort: list.sort, dir: list.dir };
  const add = ctx.can("clients:manage") && <Button asChild><Link href={`${base}/new`}><Plus />Add client</Link></Button>;
  return (
    <>
      <PageHeader title="Clients" description="Leads and customers, with everything you know about them.">{add}</PageHeader>
      <Filters search="Search clients" filters={[{ name: "status", label: "Any status", options: options(CLIENT_STATUS) }, { name: "owner", label: "Any owner", options: team }, { name: "archived", label: "Not archived", options: [{ value: "1", label: "Archived" }] }]} />
      <div className="panel overflow-x-auto">
        {list.rows.length ? (
          <table className="tbl rows">
            <thead><tr><SortTh {...th} column="name">Client</SortTh><SortTh {...th} column="status">Status</SortTh><th className="hidden md:table-cell">Contact</th><th className="num hidden sm:table-cell">Projects</th><th className="hidden lg:table-cell">Owner</th><SortTh {...th} column="createdAt" className="hidden lg:table-cell">Added</SortTh></tr></thead>
            <tbody>{list.rows.map((c) => (
              <tr key={c.id}>
                <td className="max-w-64"><Link href={`${base}/${c.id}`} className="block truncate font-semibold hover:underline">{c.companyName ?? c.name}</Link>{c.companyName && <span className="block truncate text-sm text-muted-foreground">{c.name}</span>}</td>
                <td><Status meta={CLIENT_STATUS[c.status]} /></td>
                <td className="hidden max-w-60 md:table-cell"><span className="block truncate">{c.email ?? "—"}</span>{c.phone && <span className="block text-sm text-muted-foreground">{c.phone}</span>}</td>
                <td className="num hidden sm:table-cell">{c._count.projects}</td>
                <td className="hidden lg:table-cell">{c.owner ? <span className="flex items-center gap-2"><Face person={c.owner} size={24} />{displayName(c.owner)}</span> : "—"}</td>
                <td className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">{date(c.createdAt)}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : list.filtered ? <Empty icon={Building2} title="No clients match">Try a different search, or clear the filters.</Empty>
          : <Empty icon={Building2} title="No clients yet" action={add}>Add the people you work for, or hope to. Start them as leads and move them along.</Empty>}
      </div>
      <Pager base={base} sp={sp} {...list} />
    </>
  );
}
