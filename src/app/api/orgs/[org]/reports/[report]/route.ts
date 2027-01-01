import { toCsv } from "@/lib/csv";
import { currentStatus } from "@/lib/invoice-status";
import { loadOrgContext } from "@/server/context";
import { forbiddenError, notFoundError } from "@/server/errors";
import { api, contentDisposition } from "@/server/route";
import { reports } from "@/server/services/analytics";

const cash = (c: number) => (c / 100).toFixed(2);
const hrs = (m: number) => (m / 60).toFixed(2);

/** CSV downloads: monthly, yearly, projects, team, invoices. */
export const GET = api(async (req: Request, { params }: RouteContext<"/api/orgs/[org]/reports/[report]">) => {
  const { org, report } = await params;
  const ctx = await loadOrgContext(org);
  if (!ctx.can("reports:read")) throw forbiddenError();
  const asked = Number(new URL(req.url).searchParams.get("year")), year = asked >= 2000 && asked <= 2100 ? asked : new Date().getUTCFullYear();
  const cur = ctx.org.currency;
  let rows: (string | number | null)[][];
  if (report === "monthly") {
    const r = await reports(ctx, year);
    rows = [["Month", `Invoiced (${cur})`, `Received (${cur})`, `Labour cost (${cur})`, `Net (${cur})`], ...r.months.map((m) => [m.key, cash(m.invoiced), cash(m.received), cash(m.cost), cash(m.received - m.cost)]), ["Total", cash(r.totals.invoiced), cash(r.totals.received), cash(r.totals.cost), cash(r.totals.received - r.totals.cost)]];
  } else if (report === "yearly") {
    const { years } = await reports(ctx, year);
    rows = [["Year", `Invoiced (${cur})`, `Received (${cur})`, `Labour cost (${cur})`, `Net (${cur})`]];
    for (const y of years) { const t = (await reports(ctx, y)).totals; rows.push([y, cash(t.invoiced), cash(t.received), cash(t.cost), cash(t.received - t.cost)]); }
  } else if (report === "projects") {
    rows = [["Project", "Client", `Budget (${cur})`, `Billed before tax (${cur})`, `Collected (${cur})`, "Hours", `Labour cost (${cur})`, `Profit (${cur})`, "Margin %"], ...(await reports(ctx, year)).profit.map((p) => [p.name, p.client, cash(p.budget), cash(p.billed), cash(p.received), hrs(p.minutes), cash(p.cost), cash(p.profit), p.margin])];
  } else if (report === "team") {
    rows = [["Name", "Email", `Tasks completed in ${year}`, "On time %", "Hours logged", "Open tasks", "Overdue tasks", "Open estimate (hours)", "Weekly capacity (hours)"], ...(await reports(ctx, year)).team.map((t) => [t.name, t.email, t.completed, t.onTime, hrs(t.loggedMinutes), t.openTasks, t.overdue, hrs(t.openMinutes), t.weeklyHours])];
  } else if (report === "invoices") {
    const list = await ctx.db.invoice.findMany({ where: { issueDate: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } }, orderBy: { issueDate: "asc" }, include: { client: true, project: true } });
    rows = [["Number", "Status", "Client", "Project", "Issued", "Due", "Currency", "Subtotal", "Discount", "Tax", "Total", "Paid"], ...list.map((i) => [i.number, currentStatus(i), i.client.companyName ?? i.client.name, i.project?.name ?? "", i.issueDate.toISOString().slice(0, 10), i.dueDate.toISOString().slice(0, 10), i.currency, cash(i.subtotalCents), cash(i.discountCents), cash(i.taxCents), cash(i.totalCents), cash(i.paidCents)])];
  } else throw notFoundError("That report");
  return new Response(toCsv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": contentDisposition("attachment", `${ctx.org.slug}-${report}-${year}.csv`), "cache-control": "private, no-store" } });
});
