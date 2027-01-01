"use client";
import type PusherClient from "pusher-js";

const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
export const realtimeOn = !!key;
let client: Promise<PusherClient> | undefined;

/** One socket per tab, loaded only when Pusher is configured. Returns a clean-up function. */
export function listen(channel: string, event: string, fn: () => void) {
  if (!key) return () => {};
  client ??= import("pusher-js").then(({ default: Pusher }) => new Pusher(key, { cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "us2", channelAuthorization: { endpoint: "/api/realtime/auth", transport: "ajax" } }));
  let stopped = false;
  void client.then((p) => { if (!stopped) p.subscribe(channel).bind(event, fn); });
  return () => { stopped = true; void client?.then((p) => p.channel(channel)?.unbind(event, fn)); };
}
