import "server-only";
import Pusher from "pusher";
import { env, features } from "./env";
import { log } from "./logger";

let pusher: Pusher | undefined;
export function pusherServer() {
  if (!features.realtime()) return null;
  return (pusher ??= new Pusher({ appId: env().PUSHER_APP_ID!, key: env().NEXT_PUBLIC_PUSHER_KEY!, secret: env().PUSHER_SECRET!, cluster: env().NEXT_PUBLIC_PUSHER_CLUSTER, useTLS: true }));
}

export const channels = {
  user: (id: string) => `private-user-${id}`,
  /** Staff and client channels are separate, so internal activity never reaches a portal socket. */
  project: (id: string, audience: "staff" | "client") => `private-project-${audience}-${id}`,
};

/** Payloads carry no content, only a hint to refetch: the page load applies permissions again. */
export async function publish(names: string[], event: string, data: Record<string, unknown> = {}) {
  const p = pusherServer();
  if (!p || !names.length) return;
  try { for (let i = 0; i < names.length; i += 100) await p.trigger(names.slice(i, i + 100), event, data); } catch (error) { log.warn("realtime publish failed", { event, error }); }
}
