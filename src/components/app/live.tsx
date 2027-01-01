"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { listen, realtimeOn } from "@/lib/realtime-client";

/** Re-renders the page's server data when something in the project changes. Without Pusher it checks every 30 seconds. */
export function Live({ channel }: { channel: string }) {
  const router = useRouter();
  useEffect(() => {
    if (!realtimeOn) { const t = setInterval(() => { if (!document.hidden) router.refresh(); }, 30_000); return () => clearInterval(t); }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = listen(channel, "changed", () => { clearTimeout(timer); timer = setTimeout(() => router.refresh(), 250); });
    return () => { clearTimeout(timer); stop(); };
  }, [channel, router]);
  return null;
}
