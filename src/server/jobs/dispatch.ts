import "server-only";
import { defer } from "../defer";
import { deliver, type Mail } from "../email";
import { features } from "../env";
import { log } from "../logger";
import { inngest } from "./client";

/** Queued with retries when Inngest is configured, otherwise sent right after the response. */
export async function dispatchMail(m: Mail) {
  if (features.inngest()) {
    try { await inngest.send({ name: "mail/send", data: m }); return; } catch (error) { log.warn("queue unavailable, sending inline", { error }); }
  }
  await defer("email", () => deliver(m));
}
