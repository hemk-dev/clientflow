import { dateTime } from "@/lib/format";
import type { auditLog } from "@/server/services/admin";
import { displayName } from "./bits";
type Rows = Awaited<ReturnType<typeof auditLog>>["rows"];
export function AuditTable({ rows, showOrg, timeZone }: { rows: Rows; showOrg?: boolean; timeZone: string }) {
  return <table className="tbl"><thead><tr><th>What</th><th>Who</th><th>When</th>{showOrg && <th>Organization</th>}<th className="hidden lg:table-cell">Event</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td className="min-w-48 first-letter:uppercase">{r.summary}</td><td className="whitespace-nowrap">{r.actor ? displayName(r.actor) : "System"}</td><td className="whitespace-nowrap text-muted-foreground">{dateTime(r.createdAt, timeZone)}</td>{showOrg && <td>{r.organization?.name ?? "—"}</td>}<td className="hidden font-mono text-xs text-muted-foreground lg:table-cell">{r.action}</td></tr>)}</tbody></table>;
}
