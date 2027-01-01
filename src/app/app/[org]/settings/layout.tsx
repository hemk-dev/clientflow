import { PageHeader } from "@/components/app/bits";
import { SettingsTabs } from "@/components/app/settings-tabs";
import { requireStaff } from "@/server/context";
export default async function SettingsLayout({ children, params }: LayoutProps<"/app/[org]/settings">) {
  const { org } = await params, ctx = await requireStaff(org), base = `/app/${org}/settings`;
  return <><PageHeader title="Settings" /><SettingsTabs items={[...(ctx.can("org:manage") ? [{ href: base, label: "Workspace" }] : []), ...(ctx.can("billing:manage") ? [{ href: `${base}/billing`, label: "Plan and billing" }] : []), ...(ctx.can("audit:read") ? [{ href: `${base}/audit`, label: "Audit log" }] : [])]} />{children}</>;
}
