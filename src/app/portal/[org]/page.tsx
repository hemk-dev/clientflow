import { FolderKanban } from "lucide-react";
import Link from "next/link";
import { ActivityList } from "@/components/app/activity-list";
import { Empty, PageHeader, Panel } from "@/components/app/bits";
import { PortalProjects } from "@/components/app/portal-projects";
import { Button } from "@/components/ui/button";
import { date, isPastDue, money } from "@/lib/format";
import { requirePortal } from "@/server/context";
import { portalHome } from "@/server/services/analytics";

export default async function PortalHome({ params }: PageProps<"/portal/[org]">) {
  const { org } = await params, ctx = await requirePortal(org), d = await portalHome(ctx), base = `/portal/${org}`, todo = d.reviews.length + d.invoices.length;
  return (
    <>
      <PageHeader title={`Hello, ${ctx.user.name?.split(" ")[0] ?? "there"}`} description={todo ? "A few things need you." : "Nothing needs your attention right now."} />
      {todo > 0 && <section aria-label="Needs your attention" className="panel mb-8 border-l-4 border-l-marigold"><ul className="divide-y">
        {d.reviews.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4"><div className="min-w-0 flex-1 basis-60"><p className="font-semibold">{r.title} is ready to review</p><p className="text-sm text-muted-foreground">{r.project.name}</p></div><Button asChild size="sm"><Link href={`${base}/projects/${r.project.id}?deliverable=${r.id}`}>Review</Link></Button></li>)}
        {d.invoices.map((i) => <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4"><div className="min-w-0 flex-1 basis-60"><p className="font-semibold">Invoice {i.number}, {money(i.totalCents - i.paidCents, i.currency)}</p><p className={`text-sm ${isPastDue(i.dueDate) ? "font-semibold text-bad" : "text-muted-foreground"}`}>{isPastDue(i.dueDate) ? "Was due" : "Due"} {date(i.dueDate)}</p></div><Button asChild size="sm" variant="outline"><Link href={`${base}/invoices/${i.id}`}>View invoice</Link></Button></li>)}
      </ul></section>}
      <h2 className="mb-4 text-xl font-semibold">Your projects</h2>
      {d.projects.length ? <PortalProjects org={org} projects={d.projects} /> : <div className="panel"><Empty icon={FolderKanban} title="No projects yet">They will show up here as soon as work is planned.</Empty></div>}
      <Panel title="Latest updates" className="mt-8"><ActivityList items={d.activity} /></Panel>
    </>
  );
}
