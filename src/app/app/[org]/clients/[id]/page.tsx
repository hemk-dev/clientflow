import { Archive, ArchiveRestore, FolderPlus, Mail, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { ActivityList } from "@/components/app/activity-list";
import { Bar, Face, Facts, PageHeader, Panel, Status, TabLinks, displayName } from "@/components/app/bits";
import { ActionButton, ConfirmButton } from "@/components/forms/actions";
import { InteractionForm } from "@/components/forms/interaction-form";
import { InviteClientDialog } from "@/components/forms/invite-forms";
import { Button } from "@/components/ui/button";
import { ago, date, money } from "@/lib/format";
import { currentStatus } from "@/lib/invoice-status";
import { CLIENT_STATUS, INTERACTION_TYPES, INVOICE_STATUS, PROJECT_STATUS } from "@/lib/labels";
import { deleteClient, deleteInteraction, removeMember, revokeInvitation, setClientArchived } from "@/server/actions/workspace";
import { requireStaff } from "@/server/context";
import { orNotFound } from "@/server/page";
import { getClient } from "@/server/services/clients";
import { completion } from "@/server/services/projects";

export const metadata = { title: "Client" };

export default async function ClientPage({ params, searchParams }: PageProps<"/app/[org]/clients/[id]">) {
  const { org, id } = await params, ctx = await requireStaff(org, "clients:read");
  const c = await orNotFound(getClient(ctx, id)), manage = ctx.can("clients:manage"), seesMoney = ctx.can("invoices:read");
  const asked = (await searchParams).tab, tab = ["activity", ...(seesMoney ? ["invoices"] : [])].find((t) => t === asked) ?? "overview";
  const [activity, invoices] = await Promise.all([
    tab === "activity" ? ctx.db.activityLog.findMany({ where: { clientId: id, ...(seesMoney ? {} : { entityType: { not: "invoice" } }) }, orderBy: { createdAt: "desc" }, take: 50, include: { actor: { select: { name: true, email: true, image: true } } } }) : [],
    seesMoney ? ctx.db.invoice.findMany({ where: { clientId: id }, orderBy: { issueDate: "desc" }, take: 50 }) : [],
  ]);
  const base = `/app/${org}`, here = `${base}/clients/${id}`, title = c.companyName ?? c.name;
  const open = invoices.filter((i) => i.status === "SENT" || i.status === "OVERDUE").reduce((a, i) => a + i.totalCents - i.paidCents, 0), paid = invoices.reduce((a, i) => a + i.paidCents, 0);
  return (
    <>
      <PageHeader back={{ href: `${base}/clients`, label: "Clients" }} title={title} description={[c.companyName && c.name, c.industry].filter(Boolean).join(", ") || undefined} meta={<><Status meta={CLIENT_STATUS[c.status]} />{c.archivedAt && <Status meta={{ label: "Archived", tone: "neutral" }} />}</>}>
        {c.email && <Button asChild variant="outline" size="icon"><a href={`mailto:${c.email}`} aria-label={`Email ${c.name}`}><Mail /></a></Button>}
        {manage && <Button asChild variant="outline"><Link href={`${here}/edit`}><Pencil />Edit</Link></Button>}
        {ctx.can("projects:manage") && !c.archivedAt && <Button asChild><Link href={`${base}/projects/new?client=${id}`}><FolderPlus />New project</Link></Button>}
      </PageHeader>
      <TabLinks base={here} active={tab} tabs={[{ key: "overview", label: "Overview" }, ...(seesMoney ? [{ key: "invoices", label: "Invoices", count: invoices.length }] : []), { key: "activity", label: "Activity" }]} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          {tab === "overview" && <>
            <Panel title="Projects" flush>
              {c.projects.length ? <ul className="divide-y">{c.projects.map((p) => { const v = completion(p); return (
                <li key={p.id}><Link href={`${base}/projects/${p.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-muted/50"><span className="min-w-0 flex-1 truncate font-medium">{p.name}</span><span className="hidden w-32 items-center gap-2 sm:flex"><Bar value={v} label={`${p.name} progress`} /><span className="text-sm tabular-nums">{v}%</span></span><Status meta={PROJECT_STATUS[p.status]} /></Link></li>
              ); })}</ul> : <p className="p-5 text-muted-foreground">No projects for this client yet.</p>}
            </Panel>
            <Panel title="Communication history" flush>
              {manage && <InteractionForm org={org} clientId={id} />}
              {c.interactions.length ? <ol className="divide-y">{c.interactions.map((i) => (
                <li key={i.id} className="group px-5 py-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground"><span className="font-semibold text-foreground">{INTERACTION_TYPES[i.type]}</span><span>{date(i.occurredAt)}</span><span>{displayName(i.author)}</span>
                    {manage && <ConfirmButton action={deleteInteraction.bind(null, org, { id: i.id })} variant="ghost" size="icon-xs" aria-label="Delete entry" className="ml-auto" title="Delete this entry?" description="It will be removed from the history for everyone." confirm="Delete"><Trash2 /></ConfirmButton>}</div>
                  {i.subject && <p className="mt-1.5 font-semibold">{i.subject}</p>}<p className="mt-1 break-words whitespace-pre-wrap">{i.body}</p>
                </li>
              ))}</ol> : <p className="p-5 text-muted-foreground">Calls, emails and meetings you log are listed here.</p>}
            </Panel>
          </>}
          {tab === "invoices" && <Panel title="Invoices" flush>{invoices.length ? <table className="tbl rows"><thead><tr><th>Number</th><th>Status</th><th>Due</th><th className="num">Total</th></tr></thead><tbody>{invoices.map((i) => <tr key={i.id}><td><Link href={`${base}/invoices/${i.id}`} className="font-semibold hover:underline">{i.number}</Link></td><td><Status meta={INVOICE_STATUS[currentStatus(i)]} /></td><td className="whitespace-nowrap">{date(i.dueDate)}</td><td className="num">{money(i.totalCents, i.currency)}</td></tr>)}</tbody></table> : <p className="p-5 text-muted-foreground">No invoices for this client yet.</p>}</Panel>}
          {tab === "activity" && <Panel title="Activity"><ActivityList items={activity} /></Panel>}
        </div>
        <div className="min-w-0 space-y-6">
          <Panel title="Details"><Facts items={[["Email", c.email && <a className="link" href={`mailto:${c.email}`}>{c.email}</a>], ["Phone", c.phone && <a className="link" href={`tel:${c.phone.replace(/[^+\d]/g, "")}`}>{c.phone}</a>], ["Website", c.website && <a className="link" href={c.website} target="_blank" rel="noopener noreferrer nofollow">{c.website.replace(/^https?:\/\/(www\.)?/, "")}</a>], ["Address", c.address], ["Source", c.source], ["Owner", c.owner && displayName(c.owner)], ...(seesMoney ? [["Paid to date", money(paid, ctx.org.currency)], ["Outstanding", money(open, ctx.org.currency)]] as [string, string][] : []), ["Added", date(c.createdAt)]]} />
            {c.notes && <div className="mt-5 border-t pt-4"><p className="text-sm text-muted-foreground">Notes</p><p className="mt-1 break-words whitespace-pre-wrap">{c.notes}</p></div>}</Panel>
          <Panel title="Portal access" action={manage && !c.archivedAt && <InviteClientDialog org={org} clientId={id} email={c.members.length ? "" : c.email ?? ""} />}>
            {c.members.length || c.invitations.length ? <ul className="space-y-3">
              {c.members.map((m) => <li key={m.id} className="flex items-center gap-3"><Face person={m.user} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{displayName(m.user)}</span><span className="block text-sm text-muted-foreground">{m.user.lastActiveAt ? `Active ${ago(m.user.lastActiveAt)}` : "Has not signed in yet"}</span></span>{manage && <ConfirmButton action={removeMember.bind(null, org, { id: m.id })} success="Access removed" variant="ghost" size="sm" title="Remove portal access?" description={`${displayName(m.user)} will no longer be able to open this portal.`} confirm="Remove access">Remove</ConfirmButton>}</li>)}
              {c.invitations.map((i) => <li key={i.id} className="flex items-center gap-3"><Face person={{ name: i.email }} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{i.email}</span><span className="block text-sm text-muted-foreground">{i.expiresAt < new Date() ? "Invitation expired" : "Invited, not joined yet"}</span></span>{manage && <ActionButton action={revokeInvitation.bind(null, org, { id: i.id })} success="Invitation withdrawn" variant="ghost" size="sm">Withdraw</ActionButton>}</li>)}
            </ul> : <p className="text-[0.95rem] text-muted-foreground">Nobody from this client can sign in yet.</p>}
          </Panel>
          {manage && <div className="flex flex-wrap gap-2">
            <ActionButton action={setClientArchived.bind(null, org, { id, archived: !c.archivedAt })} success={c.archivedAt ? "Client restored" : "Client archived"} variant="outline" size="sm">{c.archivedAt ? <ArchiveRestore /> : <Archive />}{c.archivedAt ? "Restore" : "Archive"}</ActionButton>
            <ConfirmButton action={deleteClient.bind(null, org, { id })} success="Client deleted" to={`${base}/clients`} variant="ghost" size="sm" className="text-destructive" title={`Delete ${title}?`} description="This permanently removes the client and their communication history. Clients with projects or invoices can only be archived." confirm="Delete client"><Trash2 />Delete</ConfirmButton>
          </div>}
        </div>
      </div>
    </>
  );
}
