import Link from "next/link";
import { Logo } from "@/components/app/logo";
import { SettingsTabs } from "@/components/app/settings-tabs";
import { UserMenu } from "@/components/app/user-menu";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/server/context";
import { myOrganizations } from "@/server/services/memberships";
export const metadata = { title: { default: "Your account", template: "%s · ClientFlow" }, robots: { index: false } };
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/account"), orgs = await myOrganizations(user.id);
  return (
    <><header className="border-b bg-card"><div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4 sm:px-6"><Link href="/app" aria-label="Back to ClientFlow" className="text-primary"><Logo /></Link><UserMenu user={user} /></div></header>
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6"><h1 className="mb-4 text-2xl font-semibold sm:text-[1.75rem]">Your account</h1><SettingsTabs items={[{ href: "/account", label: "Profile and security" }, { href: "/account/notifications", label: "Notifications" }]} />{children}
        <section className="mt-8"><h2 className="mb-3 text-lg font-semibold">Your workspaces</h2><div className="flex flex-wrap gap-2">{orgs.map((o) => <Button key={o.slug} asChild variant="outline"><Link href={`/${o.portal ? "portal" : "app"}/${o.slug}`}>{o.name}</Link></Button>)}<Button asChild variant="ghost"><Link href="/onboarding">Create a workspace</Link></Button></div></section></main></>
  );
}
