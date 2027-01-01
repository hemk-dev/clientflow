import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./db";

type Entry = {
  action: string; summary: string; entityType: string; entityId?: string | null;
  clientId?: string | null; projectId?: string | null; shared?: boolean; metadata?: Prisma.InputJsonValue;
};
type Writer = { activityLog: { create: (a: { data: Prisma.ActivityLogUncheckedCreateInput }) => Promise<unknown> } };

/** Pass the transaction as `db` when the entry must exist if and only if the change does. */
export function record(db: Writer, who: { organizationId: string | null; actorId: string | null }, e: Entry) {
  const { shared, ...rest } = e;
  return db.activityLog.create({ data: { ...rest, organizationId: who.organizationId, actorId: who.actorId, visibility: shared ? "SHARED" : "INTERNAL" } });
}
export const recordPlatform = (actorId: string | null, e: Entry, organizationId: string | null = null) => record(prisma, { organizationId, actorId }, e);
