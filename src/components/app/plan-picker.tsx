"use client";
import { Check } from "lucide-react";
import { useState } from "react";
import type { Plan } from "@/generated/prisma/client";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

type Interval = "MONTH" | "YEAR";
const cap = (n: number | null, one: string, many: string) => (n === null ? `Unlimited ${many}` : `${n} ${n === 1 ? one : many}`);
export const planLimits = (p: Plan) => [cap(p.maxMembers, "team member", "team members"), cap(p.maxClients, "active client", "active clients"), cap(p.maxProjects, "active project", "active projects"), p.maxStorageMb === null ? "Unlimited files" : p.maxStorageMb >= 1024 ? `${Math.round(p.maxStorageMb / 1024)} GB of files` : `${p.maxStorageMb} MB of files`];

export function PlanPicker({ plans, action, current, start = "MONTH", highlight }: { plans: Plan[]; action: (p: Plan, i: Interval) => React.ReactNode; current?: string; start?: Interval; highlight?: string }) {
  const [interval, setInterval] = useState<Interval>(start);
  const saving = Math.max(0, ...plans.filter((p) => p.monthlyCents && p.yearlyCents).map((p) => Math.round((1 - p.yearlyCents / (p.monthlyCents * 12)) * 100)));
  return (
    <div>
      <div role="radiogroup" aria-label="Billing period" className="mb-6 inline-flex rounded-lg border bg-card p-1">{(["MONTH", "YEAR"] as const).map((i) => <button key={i} type="button" role="radio" aria-checked={interval === i} onClick={() => setInterval(i)} className={cn("h-9 rounded-md px-4 text-sm font-semibold", interval === i ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{i === "MONTH" ? "Monthly" : `Yearly${saving ? `, save ${saving}%` : ""}`}</button>)}</div>
      <ul className="grid gap-4 lg:grid-cols-3">{plans.map((p) => {
        const cents = interval === "YEAR" ? p.yearlyCents : p.monthlyCents;
        return (
          <li key={p.id} className={cn("panel flex flex-col p-6", (p.key === highlight || p.key === current) && "border-primary ring-1 ring-primary")}>
            <h3 className="text-xl font-semibold">{p.name}</h3><p className="mt-1 text-muted-foreground">{p.description}</p>
            <p className="mt-5"><span className="font-display text-4xl font-semibold tracking-tight">{money(cents, p.currency).replace(/\.00$/, "")}</span><span className="text-muted-foreground"> {cents ? (interval === "YEAR" ? "per year" : "per month") : "forever"}</span></p>
            <div className="mt-5">{action(p, interval)}</div>
            <ul className="mt-6 space-y-2 border-t pt-5 text-[0.95rem]">{[...planLimits(p), ...p.features].map((f) => <li key={f} className="flex gap-2.5"><Check className="mt-1 size-4 shrink-0 text-chart-1" />{f}</li>)}</ul>
          </li>
        );
      })}</ul>
    </div>
  );
}
