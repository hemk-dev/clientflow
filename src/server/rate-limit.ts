import "server-only";
import { headers } from "next/headers";
import { prisma } from "./db";
import { AppError } from "./errors";

/** Fixed window kept in Postgres, so the limit holds across serverless instances. Returns true when over. */
export async function hitLimit(key: string, max: number, windowSeconds: number) {
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "expiresAt") VALUES (${key}, 1, now() + make_interval(secs => ${windowSeconds}))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."expiresAt" < now() THEN 1 ELSE "RateLimit"."count" + 1 END,
      "expiresAt" = CASE WHEN "RateLimit"."expiresAt" < now() THEN EXCLUDED."expiresAt" ELSE "RateLimit"."expiresAt" END
    RETURNING "count"`;
  return (rows[0]?.count ?? 0) > max;
}

export async function enforceLimit(key: string, max: number, windowSeconds: number) {
  if (await hitLimit(key, max, windowSeconds)) throw new AppError("RATE_LIMITED", "Too many attempts. Wait a few minutes and try again.");
}

/** Vercel sets x-real-ip itself, so a client cannot forge it there. */
export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "local";
}
