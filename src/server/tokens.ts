import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { AuthTokenType } from "@/generated/prisma/enums";
import { prisma } from "./db";

/** Only the hash is stored: a database leak does not expose working links. */
export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export async function issueAuthToken(userId: string, type: AuthTokenType, minutes: number) {
  const token = newToken();
  await prisma.$transaction([
    prisma.authToken.deleteMany({ where: { userId, type } }),
    prisma.authToken.create({ data: { userId, type, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + minutes * 60_000) } }),
  ]);
  return token;
}

/** Single use: the guarded update means two parallel requests cannot both win. */
export async function consumeAuthToken(token: string, type: AuthTokenType) {
  const row = await prisma.authToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!row || row.type !== type) return null;
  const { count } = await prisma.authToken.updateMany({ where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
  return count ? row.userId : null;
}
