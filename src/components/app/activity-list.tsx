import { ago, dateTime } from "@/lib/format";
import { Face, displayName } from "./bits";

type Entry = { id: string; summary: string; createdAt: Date; actor: { name: string | null; email: string; image: string | null } | null; organization?: { name: string } | null };
export function ActivityList({ items, empty = "Nothing has happened yet." }: { items: Entry[]; empty?: string }) {
  if (!items.length) return <p className="text-[0.95rem] text-muted-foreground">{empty}</p>;
  return (
    <ol className="space-y-4">
      {items.map((a) => (
        <li key={a.id} className="flex gap-3 text-[0.925rem] leading-snug">
          <Face person={a.actor ?? { name: "ClientFlow" }} size={26} />
          <div className="min-w-0 break-words">
            <span className="font-semibold">{a.actor ? displayName(a.actor) : "ClientFlow"}</span> {a.summary}
            <time dateTime={a.createdAt.toISOString()} title={`${dateTime(a.createdAt)} UTC`} className="mt-0.5 block text-sm text-muted-foreground">{a.organization ? `${a.organization.name}, ` : ""}{ago(a.createdAt)}</time>
          </div>
        </li>
      ))}
    </ol>
  );
}
