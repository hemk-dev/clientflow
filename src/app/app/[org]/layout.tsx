import Link from "next/link";
import { Bell } from "@/components/app/bell";
import { MobileNav, Sidebar, type NavItem } from "@/components/app/nav";
import { UserMenu } from "@/components/app/user-menu";
import type { Permission } from "@/lib/permissions";
import { requireStaff } from "@/server/context";
import { getEntitlement } from "@/server/services/billing";
import { myOrganizations } from "@/server/services/memberships";
import { inbox } from "@/server/services/notifications";

export async function generateMetadata({ params }: LayoutProps<"/app/[org]">) {
  const { org } = await requireStaff((await params).org);
  return { title: { default: org.name, template: `%s · ${org.name}` }, robots: { index: false } };
}

export default async function WorkspaceLayout({ children, params }: LayoutProps<"/app/[org]">) {
  const { org: slug } = await params;
  const ctx = await requireStaff(slug);
  const [orgs, notices, plan] = await Promise.all([myOrganizations(ctx.user.id), inbox(ctx.user.id), getEntitlement(ctx.org.id)]);
  const base = `/app/${slug}`;
  const all: (NavItem & { needs?: Permission })[] = [
    { href: base, label: "Dashboard", icon: "home", exact: true },
    { href: `${base}/clients`, label: "Clients", icon: "clients", needs: "clients:read" },
    { href: `${base}/projects`, label: "Projects", icon: "projects" },
    { href: `${base}/tasks`, label: "Tasks", icon: "tasks" },
    { href: `${base}/files`, label: "Files", icon: "files" },
    { href: `${base}/invoices`, label: "Invoices", icon: "invoices", needs: "invoices:read" },
    { href: `${base}/team`, label: "Team", icon: "team", needs: "team:read" },
    { href: `${base}/reports`, label: "Reports", icon: "reports", needs: "reports:read" },
    { href: `${base}/settings`, label: "Settings", icon: "settings", needs: "org:manage" },
  ];
  const items = all.filter((i) => !i.needs || ctx.can(i.needs)).map(({ href, label, icon, exact }) => ({ href, label, icon, exact }));
  const notice = plan.trialDaysLeft !== null ? `${plan.trialDaysLeft} ${plan.trialDaysLeft === 1 ? "day" : "days"} left in your trial` : plan.lapsed ? `Your plan ended. You are on ${plan.plan.name}.` : plan.subscription?.status === "PAST_DUE" ? "Your last payment failed." : null;
  const nav = {
    items, orgs, current: { slug, name: ctx.org.name, portal: false },
    footer: notice && ctx.can("billing:manage") ? <div className="rounded-md bg-white/8 p-3 text-sm text-white/80"><p>{notice}</p><Link href={`${base}/settings/billing`} className="mt-1 inline-block font-semibold text-marigold hover:underline">See plans</Link></div> : null,
  };
  return (
    <>
      <a href="#main" className="sr-only z-50 rounded-md bg-card px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <Sidebar {...nav} />
      <div className="lg:pl-60">
        <div className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background px-3 sm:px-6 lg:px-8">
          <MobileNav {...nav} /><span className="min-w-0 truncate font-semibold lg:hidden">{ctx.org.name}</span>
          <div className="ml-auto flex items-center gap-1"><Bell userId={ctx.user.id} initial={notices} /><UserMenu user={ctx.user} /></div>
        </div>
        <main id="main" className="mx-auto max-w-[84rem] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">{children}</main>
      </div>
    </>
  );
}
