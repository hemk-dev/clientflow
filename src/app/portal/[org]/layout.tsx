import Link from "next/link";
import { Bell } from "@/components/app/bell";
import { PortalTabs } from "@/components/app/nav";
import { UserMenu } from "@/components/app/user-menu";
import { requirePortal } from "@/server/context";
import { myOrganizations } from "@/server/services/memberships";
import { inbox } from "@/server/services/notifications";

export async function generateMetadata({ params }: LayoutProps<"/portal/[org]">) {
  const { org } = await requirePortal((await params).org);
  return { title: { default: `${org.name} client portal`, template: `%s · ${org.name}` }, robots: { index: false } };
}
/** The agency's name leads here. ClientFlow stays in the footer. */
export default async function PortalLayout({ children, params }: LayoutProps<"/portal/[org]">) {
  const { org } = await params, ctx = await requirePortal(org), base = `/portal/${org}`;
  const [notices, client, orgs] = await Promise.all([inbox(ctx.user.id), ctx.db.client.findFirst({ where: { id: ctx.clientId }, select: { name: true, companyName: true } }), myOrganizations(ctx.user.id)]);
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 rounded-md bg-card px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <header className="border-b bg-card"><div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex items-center gap-3 pt-4 pb-2"><Link href={base} className="min-w-0"><span className="block truncate font-display text-xl font-semibold tracking-tight">{ctx.org.name}</span><span className="block truncate text-sm text-muted-foreground">Portal for {client?.companyName ?? client?.name}</span></Link>
          <div className="ml-auto flex items-center gap-1">{orgs.length > 1 && <Link href={orgs.find((o) => o.slug !== org)!.portal ? `/portal/${orgs.find((o) => o.slug !== org)!.slug}` : `/app/${orgs.find((o) => o.slug !== org)!.slug}`} className="hidden px-2 text-sm font-semibold text-primary hover:underline sm:block">{orgs.find((o) => o.slug !== org)!.name}</Link>}<Bell userId={ctx.user.id} initial={notices} /><UserMenu user={ctx.user} /></div></div>
        <PortalTabs items={[{ href: base, label: "Overview", exact: true }, { href: `${base}/projects`, label: "Projects" }, { href: `${base}/files`, label: "Files" }, { href: `${base}/invoices`, label: "Invoices" }]} />
      </div></header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6 sm:py-10">{children}</main>
      <footer className="mx-auto w-full max-w-6xl px-4 py-6 text-sm text-muted-foreground sm:px-6">{ctx.org.billingEmail && <>Questions? Write to <a className="link" href={`mailto:${ctx.org.billingEmail}`}>{ctx.org.billingEmail}</a>. </>}Powered by ClientFlow.</footer>
    </div>
  );
}
