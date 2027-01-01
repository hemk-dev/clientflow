import "server-only";
import { Resend } from "resend";
import { prisma } from "../db";
import { defer } from "../defer";
import { env, features } from "../env";
import { log } from "../logger";

export type Mail = { to: string; subject: string; html: string };
let resend: Resend | undefined;

export async function deliver(mail: Mail) {
  let status = "captured", error: string | undefined;
  if (features.email()) {
    const res = await (resend ??= new Resend(env().RESEND_API_KEY)).emails.send({ from: env().EMAIL_FROM, to: mail.to, subject: mail.subject, html: mail.html });
    status = res.error ? "failed" : "sent";
    error = res.error?.message;
  }
  // The body is kept only for the local mailbox. In production it may hold sign-in links.
  await prisma.emailLog.create({ data: { to: mail.to, subject: mail.subject, html: features.devMailbox() ? mail.html : null, status, error } });
  if (error) { log.error("email failed", { subject: mail.subject, error }); throw new Error(`Email failed: ${error}`); }
}

/** Sends without making the user wait. Used for mail with secret links, which must not pass through a queue. */
export const sendMail = (mail: Mail) => defer("email", () => deliver(mail));
