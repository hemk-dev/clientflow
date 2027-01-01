import "server-only";
import type { SessionUser } from "../context";
import { prisma } from "../db";

export async function inbox(userId: string, take = 12) {
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take, select: { id: true, type: true, title: true, body: true, href: true, readAt: true, createdAt: true, organization: { select: { name: true } } } }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { items, unread };
}
export async function markRead(user: SessionUser, { id }: { id: string | null }) {
  await prisma.notification.updateMany({ where: { userId: user.id, readAt: null, ...(id ? { id } : {}) }, data: { readAt: new Date() } });
  return null;
}
