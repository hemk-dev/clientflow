import { Bell } from "@/components/app/bell";
import { MobileNav, Sidebar } from "@/components/app/nav";
import { UserMenu } from "@/components/app/user-menu";
import { requireSuperAdmin } from "@/server/context";
import { inbox } from "@/server/services/notifications";
export const metadata = { title: { default: "Platform admin", template: "%s · Platform admin" }, robots: { index: false } };
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSuperAdmin(), notices = await inbox(user.id);
  const nav = { heading: "Platform admin", items: [{ href: "/admin", label: "Overview", icon: "home" as const, exact: true }, { href: "/admin/organizations", label: "Organizations", icon: "orgs" as const }, { href: "/admin/users", label: "Users", icon: "users" as const }, { href: "/admin/plans", label: "Plans", icon: "plans" as const }, { href: "/admin/audit", label: "Audit log", icon: "audit" as const }] };
  return <><Sidebar {...nav} /><div className="lg:pl-60"><div className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background px-3 sm:px-6 lg:px-8"><MobileNav {...nav} /><div className="ml-auto flex items-center gap-1"><Bell userId={user.id} initial={notices} /><UserMenu user={user} /></div></div><main id="main" className="mx-auto max-w-[84rem] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">{children}</main></div></>;
}
