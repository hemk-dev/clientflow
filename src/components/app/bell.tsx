"use client";
import { Bell as BellIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ago } from "@/lib/format";
import { listen, realtimeOn } from "@/lib/realtime-client";
import { cn } from "@/lib/utils";
import { markRead } from "@/server/actions/account";

export type Notice = { id: string; title: string; body: string | null; href: string | null; readAt: string | Date | null; createdAt: string | Date; organization: { name: string } | null };

export function Bell({ userId, initial, tone = "light" }: { userId: string; initial: { items: Notice[]; unread: number }; tone?: "light" | "dark" }) {
  const [data, setData] = useState(initial);
  const load = useCallback(async () => {
    try { const r = await fetch("/api/notifications"); if (r.ok) setData(await r.json()); } catch { /* offline: the next poll tries again */ }
  }, []);
  useEffect(() => {
    if (realtimeOn) return listen(`private-user-${userId}`, "notification", load);
    const t = setInterval(() => { if (!document.hidden) void load(); }, 30_000);
    return () => clearInterval(t);
  }, [userId, load]);
  const read = async (id: string | null) => {
    setData((d) => ({ unread: id ? Math.max(0, d.unread - (d.items.find((i) => i.id === id)?.readAt ? 0 : 1)) : 0, items: d.items.map((i) => (!id || i.id === id ? { ...i, readAt: i.readAt ?? new Date() } : i)) }));
    await markRead({ id });
  };
  return (
    <DropdownMenu onOpenChange={(o) => { if (o) void load(); }}>
      <DropdownMenuTrigger aria-label={`Notifications, ${data.unread} unread`} className={cn("relative grid size-10 place-items-center rounded-md", tone === "dark" ? "text-white/80 hover:bg-white/10" : "hover:bg-muted")}>
        <BellIcon className="size-5" />
        {data.unread > 0 && <span className="absolute top-1 right-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-marigold px-1 text-[0.68rem] font-bold text-pine">{data.unread > 99 ? "99+" : data.unread}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(23rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="font-semibold">Notifications</p>
          {data.unread > 0 && <button type="button" className="text-sm font-semibold text-primary hover:underline" onClick={() => void read(null)}>Mark all as read</button>}
        </div>
        <div className="max-h-96 overflow-y-auto p-1">
          {data.items.length === 0 && <p className="px-4 py-8 text-center text-[0.925rem] text-muted-foreground">You are all caught up.</p>}
          {data.items.map((n) => (
            <DropdownMenuItem key={n.id} asChild className="items-start gap-3 rounded-md px-3 py-2.5 whitespace-normal">
              <Link href={n.href ?? "#"} onClick={() => { if (!n.readAt) void read(n.id); }}>
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-marigold")}>{!n.readAt && <span className="sr-only">Unread</span>}</span>
                <span className="min-w-0 break-words"><span className={cn("block leading-snug", !n.readAt && "font-semibold")}>{n.title}</span>{n.body && <span className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">{n.body}</span>}<span suppressHydrationWarning className="mt-0.5 block text-xs text-muted-foreground">{ago(n.createdAt)}</span></span>
              </Link>
            </DropdownMenuItem>
          ))}
        </div>
        <div className="border-t p-1"><DropdownMenuItem asChild className="justify-center py-2 font-semibold text-primary"><Link href="/account/notifications">See all and change settings</Link></DropdownMenuItem></div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
