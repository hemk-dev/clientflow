"use client";
import { Lock, MessageSquare, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ago, dateTime } from "@/lib/format";
import { splitMentions } from "@/lib/mentions";
import { cn } from "@/lib/utils";
import { addComment, deleteComment } from "@/server/actions/workspace";
import { ConfirmButton, useAction } from "../forms/actions";
import { displayName, Face } from "./bits";

type Comment = { id: string; body: string; visibility: "INTERNAL" | "SHARED"; createdAt: Date; author: { id: string; name: string | null; email: string; image: string | null } | null };
type Props = {
  org: string; target: { projectId: string; taskId?: string; deliverableId?: string }; comments: Comment[]; me: string; moderator?: boolean;
  people: { id: string; name: string }[]; /** "choice" lets staff pick who sees it. */ audience: "internal" | "shared" | "choice"; placeholder?: string;
};

export function Comments({ org, target, comments, me, moderator, people, audience, placeholder = "Write a comment" }: Props) {
  const [body, setBody] = useState(""), [shared, setShared] = useState(audience === "shared"), [query, setQuery] = useState<string | null>(null), [pick, setPick] = useState(0);
  // What the writer sees is "@Name". Ids are added back when the comment is sent.
  const mentioned = useRef(new Map<string, string>());
  const box = useRef<HTMLTextAreaElement>(null);
  const { pending, run } = useAction();
  const matches = query === null ? [] : people.filter((p) => p.id !== me && p.name.toLowerCase().includes(query.toLowerCase())).slice(0, 6);

  const change = (v: string, caret: number) => {
    setBody(v); setPick(0);
    setQuery(/(?:^|\s)@([^\s@][^@\n]{0,30}|)$/.exec(v.slice(0, caret))?.[1] ?? null);
  };
  const choose = (p: { id: string; name: string }) => {
    const caret = box.current?.selectionStart ?? body.length, start = body.lastIndexOf("@", caret - 1), name = p.name.replace(/[\]\n]/g, "");
    mentioned.current.set(name, p.id);
    setBody(`${body.slice(0, start)}@${name} ${body.slice(caret)}`); setQuery(null);
    requestAnimationFrame(() => { const at = start + name.length + 2; box.current?.focus(); box.current?.setSelectionRange(at, at); });
  };
  const send = () => {
    if (!body.trim() || pending) return;
    // Longest names first, so "Ann Lee" is not mistaken for "Ann".
    const names = [...mentioned.current].sort((a, b) => b[0].length - a[0].length);
    const pattern = names.length ? new RegExp(`@(${names.map(([n]) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g") : null;
    const text = pattern ? body.replace(pattern, (_, n: string) => `@[${n}](${mentioned.current.get(n)})`) : body;
    run(() => addComment(org, { ...target, body: text, shared }), { then: () => { setBody(""); mentioned.current.clear(); } });
  };

  return (
    <div>
      {comments.length ? (
        <ol className="mb-5 space-y-5">{comments.map((c) => (
          <li key={c.id} className="flex gap-3">
            <Face person={c.author} size={32} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 text-sm"><span className="font-semibold">{displayName(c.author)}</span><time suppressHydrationWarning dateTime={new Date(c.createdAt).toISOString()} title={`${dateTime(c.createdAt)} UTC`} className="text-muted-foreground">{ago(c.createdAt)}</time>
                {audience === "choice" && c.visibility === "INTERNAL" && <span className="inline-flex items-center gap-1 text-muted-foreground"><Lock className="size-3" />Team only</span>}
                {(c.author?.id === me || moderator) && <ConfirmButton action={deleteComment.bind(null, org, { id: c.id })} variant="ghost" size="icon-xs" aria-label="Delete comment" className="ml-auto" title="Delete this comment?" description="It disappears for everyone." confirm="Delete"><Trash2 /></ConfirmButton>}</div>
              <p className="mt-1 break-words whitespace-pre-wrap">{splitMentions(c.body).map((s, i) => (s.mention ? <span key={i} className="rounded-sm bg-info-bg px-1 font-medium text-info">{s.text}</span> : s.text))}</p>
            </div>
          </li>
        ))}</ol>
      ) : <p className="mb-5 flex items-center gap-2 text-[0.95rem] text-muted-foreground"><MessageSquare className="size-4" />No comments yet.</p>}
      <div className="relative">
        <textarea ref={box} value={body} rows={3} maxLength={4500} aria-label={placeholder} placeholder={people.length > 1 ? `${placeholder}. Type @ to mention someone.` : placeholder} className="field resize-y"
          onChange={(e) => change(e.target.value, e.target.selectionStart)} onBlur={() => setTimeout(() => setQuery(null), 150)}
          onKeyDown={(e) => {
            if (matches.length) {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setPick((i) => (i + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length); return; }
              if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); choose(matches[pick]); return; }
              if (e.key === "Escape") { e.stopPropagation(); setQuery(null); return; }
            }
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
          }} />
        {matches.length > 0 && <ul role="listbox" aria-label="People" className="absolute inset-x-0 bottom-full z-10 mb-1 max-w-72 overflow-hidden rounded-md border bg-card p-1 shadow-lg">{matches.map((p, i) => <li key={p.id} role="option" aria-selected={i === pick}><button type="button" tabIndex={-1} onMouseDown={(e) => { e.preventDefault(); choose(p); }} className={cn("flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left", i === pick && "bg-muted")}><Face person={p} size={22} />{p.name}</button></li>)}</ul>}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        {audience === "choice" ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} className="size-4 accent-(--primary)" />Visible to the client</label> : <span className="text-sm text-muted-foreground">{audience === "shared" ? "Everyone on the project, client included, can read this." : "Only your team can read this."}</span>}
        <Button type="button" size="sm" disabled={pending || !body.trim()} onClick={send}>{pending ? "Sending" : "Send"}</Button>
      </div>
    </div>
  );
}
