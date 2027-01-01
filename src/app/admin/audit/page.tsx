import { ScrollText } from "lucide-react";
import { AuditTable } from "@/components/app/audit-table";
import { Empty, PageHeader, Pager } from "@/components/app/bits";
import { Filters } from "@/components/app/filters";
import { AUDIT_TYPES } from "@/lib/audit-types";
import { requireSuperAdmin } from "@/server/context";
import { auditLog } from "@/server/services/admin";
export const metadata = { title: "Audit log" };
export default async function AdminAudit({ searchParams }: PageProps<"/admin/audit">) {
  const me = await requireSuperAdmin(), sp = await searchParams, list = await auditLog(sp);
  return <><PageHeader title="Audit log" description="Every recorded change, across all organizations." /><Filters search="Search by person, event or text" filters={[{ name: "type", label: "Everything", options: AUDIT_TYPES }]} /><div className="panel overflow-x-auto">{list.rows.length ? <AuditTable rows={list.rows} showOrg timeZone={me.timezone} /> : <Empty icon={ScrollText} title="Nothing matches" />}</div><Pager base="/admin/audit" sp={sp} {...list} /></>;
}
