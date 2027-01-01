import Link from "next/link";
import { Panel } from "@/components/app/bits";
import { PrefsForm } from "@/components/forms/account-forms";
import { ActionButton } from "@/components/forms/actions";
import { ago } from "@/lib/format";
import { markRead } from "@/server/actions/account";
import { requireUser } from "@/server/context";
import { features } from "@/server/env";
import { inbox } from "@/server/services/notifications";
export const metadata = { title: "Notifications" };
export default async function Notifications() {
  const user = await requireUser("/account/notifications"), { items, unread } = await inbox(user.id, 50);
  return <div className="space-y-6"><Panel title="What to tell you about" flush><PrefsForm prefs={user.notificationPrefs} emailOn={features.email()} /></Panel><Panel title="Recent notifications" flush action={unread > 0 && <ActionButton variant="outline" size="sm" action={markRead.bind(null, { id: null })}>Mark all as read</ActionButton>}>{items.length ? <ul className="divide-y">{items.map((n) => <li key={n.id} className="px-5 py-3.5"><p className={n.readAt ? "" : "font-semibold"}>{n.href ? <Link href={n.href} className="hover:underline">{n.title}</Link> : n.title}</p>{n.body && <p className="text-[0.95rem] text-muted-foreground">{n.body}</p>}<p className="text-sm text-muted-foreground">{n.organization?.name}{n.organization && ", "}{ago(n.createdAt)}</p></li>)}</ul> : <p className="p-5 text-muted-foreground">Nothing yet.</p>}</Panel></div>;
}
