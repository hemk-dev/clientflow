import { ScrollText } from "lucide-react";
import { AuditTable } from "@/components/app/audit-table";
import { Empty, Pager } from "@/components/app/bits";
import { Filters } from "@/components/app/filters";
import { AUDIT_TYPES } from "@/lib/audit-types";
import { requireStaff } from "@/server/context";
import { auditLog } from "@/server/services/admin";
export const metadata = { title: "Audit log" };
export default async function AuditPage({ params, searchParams }: PageProps<"/app/[org]/settings/audit">) {
  const { org } = await params, sp = await searchParams, ctx = await requireStaff(org, "audit:read"), list = await auditLog(sp, ctx.org.id);
  return <><Filters search="Search the log" filters={[{ name: "type", label: "Everything", options: AUDIT_TYPES.slice(0, 12) }]} /><div className="panel overflow-x-auto">{list.rows.length ? <AuditTable rows={list.rows} timeZone={ctx.user.timezone} /> : <Empty icon={ScrollText} title="Nothing matches">Important changes in this workspace are recorded here.</Empty>}</div><Pager base={`/app/${org}/settings/audit`} sp={sp} {...list} /></>;
}
