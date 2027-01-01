import "server-only";
import { prefFor, type NotificationType } from "@/lib/notification-types";
import { prisma } from "./db";
import { appUrl } from "./env";
import { mail } from "./email/templates";
import { dispatchMail } from "./jobs/dispatch";
import { channels, publish } from "./realtime";

type Notice = { organizationId: string; userIds: (string | null | undefined)[]; except?: string; type: NotificationType; title: string; body?: string; href: string; dedupe?: string };

/** In-app row, realtime ping and email, each according to the person's own preferences. */
export async function notify(n: Notice) {
  const ids = [...new Set(n.userIds)].filter((id): id is string => !!id && id !== n.except);
  if (!ids.length) return;
  // Only people who still belong to the organization hear about it.
  const users = await prisma.user.findMany({
    where: { id: { in: ids }, disabledAt: null, memberships: { some: { organizationId: n.organizationId } } },
    select: { id: true, email: true, notificationPrefs: true },
  });
  const pinged: string[] = [];
  for (const u of users) {
    const pref = prefFor(u.notificationPrefs, n.type);
    if (!pref.inApp && !pref.email) continue;
    const key = n.dedupe ? `${n.dedupe}:${u.id}` : null;
    // The row is the dedupe record too, so it is written (as read) even for email-only people.
    const { count } = await prisma.notification.createMany({
      data: [{ organizationId: n.organizationId, userId: u.id, type: n.type, title: n.title, body: n.body, href: n.href, dedupeKey: key, readAt: pref.inApp ? null : new Date() }],
      skipDuplicates: true,
    });
    if (!count) continue;
    if (pref.inApp) pinged.push(channels.user(u.id));
    if (pref.email) await dispatchMail({ to: u.email, ...mail.notice(n.title, n.body ?? null, appUrl(n.href)) });
  }
  await publish(pinged, "notification");
}
