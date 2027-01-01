import "server-only";
import type { z } from "zod";
import type { changePasswordSchema, profileSchema, prefsSchema, registerSchema, resetSchema } from "@/lib/validation";
import { NOTIFICATION_TYPES } from "@/lib/notification-types";
import type { SessionUser } from "../context";
import { prisma } from "../db";
import { sendMail } from "../email";
import { mail } from "../email/templates";
import { appUrl } from "../env";
import { AppError } from "../errors";
import { hashPassword, verifyPassword } from "../password";
import { clientIp, enforceLimit } from "../rate-limit";
import { consumeAuthToken, hashToken, issueAuthToken } from "../tokens";

const DAY = 24 * 60;

async function sendVerification(user: { id: string; email: string; name: string | null }) {
  const token = await issueAuthToken(user.id, "EMAIL_VERIFY", DAY);
  await sendMail({ to: user.email, ...mail.verify(user.name ?? "there", appUrl(`/verify-email?token=${token}`)) });
}

/** The reply is the same whether or not the address has an account. */
export async function register(input: z.output<typeof registerSchema>) {
  await enforceLimit(`register:${await clientIp()}`, 20, 3600);
  const passwordHash = await hashPassword(input.password);
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    await sendMail({ to: input.email, ...mail.existing(appUrl("/login")) });
    return { verified: false };
  }
  // Holding the invitation link proves the address is theirs, so it needs no second email.
  const invite = input.inviteToken ? await prisma.invitation.findUnique({ where: { tokenHash: hashToken(input.inviteToken) } }) : null;
  const verified = !!invite && invite.status === "PENDING" && invite.expiresAt > new Date() && invite.email === input.email;
  const user = await prisma.user.create({ data: { name: input.name, email: input.email, passwordHash, emailVerified: verified ? new Date() : null } });
  if (!verified) await sendVerification(user);
  return { verified };
}

export async function resendVerification({ email }: { email: string }) {
  await enforceLimit(`resend:${email}`, 4, 3600);
  const user = await prisma.user.findUnique({ where: { email } });
  if (user && !user.emailVerified) await sendVerification(user);
  return null;
}

export async function verifyEmail(token: string) {
  const userId = await consumeAuthToken(token, "EMAIL_VERIFY");
  if (!userId) return false;
  await prisma.user.update({ where: { id: userId }, data: { emailVerified: new Date() } });
  return true;
}

export async function requestReset({ email }: { email: string }) {
  await enforceLimit(`reset:ip:${await clientIp()}`, 20, 3600);
  await enforceLimit(`reset:${email}`, 4, 3600);
  const user = await prisma.user.findUnique({ where: { email } });
  if (user && !user.disabledAt) {
    const token = await issueAuthToken(user.id, "PASSWORD_RESET", 60);
    await sendMail({ to: email, ...mail.reset(appUrl(`/reset-password?token=${token}`)) });
  }
  return null;
}

export async function resetPassword({ token, password }: z.output<typeof resetSchema>) {
  const passwordHash = await hashPassword(password);
  const userId = await consumeAuthToken(token, "PASSWORD_RESET");
  if (!userId) throw new AppError("INVALID", "This link has expired or was already used. Ask for a new one.");
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  await prisma.$transaction([
    // The reset link went to their inbox, so it confirms the address as well.
    prisma.user.update({ where: { id: userId }, data: { passwordHash, emailVerified: user.emailVerified ?? new Date() } }),
    prisma.userSession.deleteMany({ where: { userId } }),
  ]);
  return null;
}

export async function updateProfile(user: SessionUser, data: z.output<typeof profileSchema>) {
  await prisma.user.update({ where: { id: user.id }, data });
  return null;
}

export async function changePassword(user: SessionUser, input: z.output<typeof changePasswordSchema>) {
  await enforceLimit(`password:${user.id}`, 8, 900);
  const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  if (row.passwordHash && !(await verifyPassword(input.current, row.passwordHash))) {
    throw new AppError("INVALID", "That is not your current password.", { current: "That is not your current password." });
  }
  const passwordHash = await hashPassword(input.password);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
    prisma.userSession.deleteMany({ where: { userId: user.id, id: { not: user.sessionId } } }),
  ]);
  return null;
}

export async function savePrefs(user: SessionUser, prefs: z.output<typeof prefsSchema>) {
  const known = Object.fromEntries(Object.entries(prefs).filter(([k]) => Object.hasOwn(NOTIFICATION_TYPES, k)));
  await prisma.user.update({ where: { id: user.id }, data: { notificationPrefs: known } });
  return null;
}

export async function revokeSession(user: SessionUser, { id }: { id: string }) {
  await prisma.userSession.deleteMany({ where: { id, userId: user.id } });
  return null;
}
export async function revokeOtherSessions(user: SessionUser) {
  await prisma.userSession.deleteMany({ where: { userId: user.id, id: { not: user.sessionId } } });
  return null;
}
