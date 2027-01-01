import { Panel } from "@/components/app/bits";
import { PasswordForm, ProfileForm } from "@/components/forms/account-forms";
import { ActionButton } from "@/components/forms/actions";
import { ago } from "@/lib/format";
import { revokeOtherSessions, revokeSession } from "@/server/actions/account";
import { requireUser } from "@/server/context";
import { prisma } from "@/server/db";
const device = (ua: string | null) => {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "unknown system";
  return `${browser} on ${os}`;
};
export default async function Account() {
  const user = await requireUser("/account"), sessions = await prisma.userSession.findMany({ where: { userId: user.id, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" } });
  const zones = [...new Set(["UTC", user.timezone, ...Intl.supportedValuesOf("timeZone")])];
  return (
    <div className="space-y-6"><Panel title="Profile" action={<span className="truncate text-sm text-muted-foreground">{user.email}</span>}><ProfileForm user={user} zones={zones} /></Panel><Panel title="Password"><PasswordForm hasPassword={user.hasPassword} /></Panel>
      <Panel title="Where you are signed in" flush action={sessions.length > 1 && <ActionButton variant="outline" size="sm" action={revokeOtherSessions.bind(null, {})} success="Other devices signed out">Sign out the others</ActionButton>}><ul className="divide-y">{sessions.map((s) => <li key={s.id} className="flex items-center justify-between gap-4 px-5 py-3.5"><div><p className="font-medium">{device(s.userAgent)}</p><p className="text-sm text-muted-foreground">{s.id === user.sessionId ? "This device" : `Last used ${ago(s.lastSeenAt)}`}</p></div>{s.id !== user.sessionId && <ActionButton variant="ghost" size="sm" action={revokeSession.bind(null, { id: s.id })} success="Signed out">Sign out</ActionButton>}</li>)}</ul></Panel></div>
  );
}
