"use client";
import { Eye, EyeOff, MoveHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Mark } from "@/components/app/logo";
import { cn } from "@/lib/utils";

const TEAM = { bar: "bg-pine text-white", body: "bg-[#102f27] text-white" };
const tag = "rounded-full px-2 py-0.5 text-[0.7rem] font-semibold whitespace-nowrap";

/** Everything here is drawn in HTML at the size of the real screens, using one sample project. */
function TeamView() {
  const columns = [
    { name: "To do", cards: [["Photograph the bakery", "Fri"], ["Write allergy page", "Mon"]] },
    { name: "In progress", cards: [["Build order form", "Today"], ["Menu page on mobile", "Thu"]] },
    { name: "Review", cards: [["Homepage design", "Waiting on client"]] },
  ];
  return (
    <div className={cn("flex h-full flex-col", TEAM.body)}>
      <div className={cn("flex items-center gap-3 px-5 py-3.5 text-sm", TEAM.bar)}><Mark className="size-5" /><span className="font-semibold">Your studio</span><span className="text-white/60">Projects</span><span className="hidden text-white/60 sm:inline">Tasks</span><span className="hidden text-white/60 sm:inline">Reports</span></div>
      <div className="flex-1 p-5 sm:p-7">
        <p className="font-display text-2xl font-semibold tracking-tight">Bakery website</p>
        <dl className="mt-4 flex gap-7 text-sm">{[["Budget", "$8,400"], ["Time cost", "$3,120"], ["Margin", "62%"]].map(([k, v]) => <div key={k}><dt className="text-white/60">{k}</dt><dd className="font-display text-xl font-semibold tabular-nums">{v}</dd></div>)}</dl>
        <div className="mt-6 grid grid-cols-3 gap-3">{columns.map((c) => <div key={c.name}><p className="mb-2 text-xs font-semibold text-white/70">{c.name}</p>{c.cards.map(([t, d]) => <div key={t} className="mb-2 rounded-md bg-white p-2.5 text-pine sm:p-3"><p className="text-[0.8rem] leading-snug font-semibold sm:text-sm">{t}</p><p className={cn("mt-2 text-[0.7rem] sm:text-xs", c.name === "Review" ? "font-semibold text-warn" : "text-muted-foreground")}>{d}</p></div>)}</div>)}</div>
        <div className="mt-3 rounded-md bg-pine-soft p-3.5 text-sm"><p className="flex items-center gap-1.5 text-xs font-semibold text-marigold"><EyeOff className="size-3.5" />Team only</p><p className="mt-1">They always ask for a darker header. Have one ready.</p></div>
      </div>
    </div>
  );
}
function ClientView() {
  return (
    <div className="flex h-full flex-col bg-white text-foreground">
      <div className="flex items-center justify-end gap-4 border-b px-5 py-3.5 text-sm"><span className="hidden text-muted-foreground sm:inline">Overview</span><span className="font-semibold">Projects</span><span className="text-muted-foreground">Files</span><span className="text-muted-foreground">Invoices</span></div>
      <div className="relative flex flex-1 flex-col items-end bg-background p-5 text-right sm:p-7">
        <div className="absolute top-7 left-7 hidden w-[32%] text-left text-sm xl:block"><p className="font-semibold">Messages</p><p className="mt-3 rounded-lg bg-white p-3">We are closed on the 14th, could that show on the site?</p><p className="mt-2 rounded-lg bg-secondary p-3">Yes. You can add closed days yourself.</p><p className="mt-6 font-semibold">To pay</p><p className="mt-3 flex justify-between rounded-lg border bg-white p-3"><span>INV-0042</span><span className="font-semibold tabular-nums">$4,200</span></p></div>
        <p className="font-display text-2xl font-semibold tracking-tight">Bakery website</p>
        <div className="mt-4 w-full max-w-sm"><p className="mb-1.5 text-sm"><span className="font-display text-xl font-semibold">60%</span> done</p><div className="h-2 overflow-hidden rounded-full bg-[#d9e4e0]"><div className="h-full w-3/5 bg-chart-1" /></div></div>
        <div className="mt-5 w-full max-w-sm rounded-lg border border-l-4 border-l-marigold bg-white p-4 text-left"><p className="font-semibold">Homepage design</p><p className="mt-0.5 text-sm text-muted-foreground">Ready for you to review</p><div className="mt-3.5 flex gap-2 text-sm font-semibold"><span className="rounded-md bg-primary px-3.5 py-2 text-white">Approve</span><span className="rounded-md border border-input px-3.5 py-2">Ask for changes</span></div></div>
        <ul className="mt-4 w-full max-w-sm space-y-2.5 text-left text-sm">{[["Brand and logo", "Approved", "bg-good-bg text-good"], ["Order form", "In the works", "bg-neutral-bg text-neutral"]].map(([t, s, c]) => <li key={t} className="flex items-center justify-between rounded-lg border bg-white px-4 py-3"><span className="font-medium">{t}</span><span className={cn(tag, c)}>{s}</span></li>)}</ul>
      </div>
    </div>
  );
}

export function TwoSides() {
  const [at, setAt] = useState(50), [glide, setGlide] = useState(true), box = useRef<HTMLDivElement>(null), touched = useRef(false);
  // Half and half is too narrow to read on a phone, so it shows the split, then settles on one side.
  useEffect(() => {
    if (!window.matchMedia("(max-width: 639px)").matches) return;
    const t = setTimeout(() => { if (!touched.current) setAt(100); }, 1400);
    return () => clearTimeout(t);
  }, []);
  const drag = (e: React.PointerEvent) => {
    touched.current = true;
    if (e.type === "pointerdown") { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); setGlide(false); }
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = box.current!.getBoundingClientRect();
    setAt(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)));
  };
  const go = (v: number) => { touched.current = true; setGlide(true); setAt(v); };
  const ease = glide ? "duration-500 ease-[cubic-bezier(0.77,0,0.175,1)]" : "duration-0";
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Choose a side">
        {([["Your team sees", 100], ["Both", 50], ["Your client sees", 0]] as const).map(([label, v]) => <button key={v} type="button" aria-pressed={at === v} onClick={() => go(v)} className={cn("h-10 rounded-md px-3.5 text-sm font-semibold transition-colors", at === v ? "bg-marigold text-pine" : "text-white/80 hover:bg-white/10")}>{label}</button>)}
      </div>
      <div ref={box} className="two-sides relative h-[31rem] touch-pan-y overflow-hidden rounded-xl bg-white shadow-[0_40px_90px_-30px_rgb(0_0_0/0.65)] select-none" onPointerDown={drag} onPointerMove={drag}>
        <div aria-hidden className="absolute inset-0"><ClientView /></div>
        <div aria-hidden className={cn("absolute inset-0 transition-[clip-path]", ease)} style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }}><TeamView /></div>
        <div aria-hidden className={cn("pointer-events-none absolute inset-0 transition-transform", ease)} style={{ transform: `translateX(${at}%)` }}><span className="absolute inset-y-0 -left-px w-0.5 bg-marigold" /><span className="absolute top-[88%] left-0 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-marigold text-pine shadow-lg"><MoveHorizontal className="size-5" /></span></div>
        <input type="range" min={0} max={100} step={5} value={Math.round(at)} onChange={(e) => go(Number(e.target.value))} aria-label="Slide between what your team sees and what your client sees" className="peer pointer-events-none absolute inset-0 size-full opacity-0" />
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-xl peer-focus-visible:ring-4 peer-focus-visible:ring-marigold peer-focus-visible:ring-inset" />
      </div>
      <p className="mt-4 flex items-start gap-2 text-sm text-white/70"><Eye className="mt-0.5 size-4 shrink-0" />Sample project. Your client never sees budgets, margins, team notes or tasks you have not shared.</p>
    </div>
  );
}
