import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { DEFAULT_PLANS } from "../src/lib/plans";
import { db } from "./client";

/** Safe to run more than once: it adds what is missing and never overwrites. */
async function main() {
  await db.plan.createMany({ data: DEFAULT_PLANS, skipDuplicates: true });
  console.log(`Plans ready: ${(await db.plan.findMany({ orderBy: { position: "asc" } })).map((p) => p.name).join(", ")}`);

  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) return console.log("SUPER_ADMIN_EMAIL is empty, so no platform admin was created.");
  if (await db.user.findUnique({ where: { email } })) {
    await db.user.update({ where: { email }, data: { isSuperAdmin: true } });
    return console.log(`${email} is a platform admin.`);
  }
  const given = process.env.SUPER_ADMIN_PASSWORD, password = given || randomBytes(12).toString("base64url");
  if (password.length < 10) throw new Error("SUPER_ADMIN_PASSWORD needs at least 10 characters.");
  await db.user.create({ data: { email, name: "Platform admin", passwordHash: await bcrypt.hash(password, 12), emailVerified: new Date(), isSuperAdmin: true } });
  console.log(`Created the platform admin ${email}${given ? "." : ` with the password ${password} (shown once, change it after signing in).`}`);
}
main().then(() => db.$disconnect(), async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
