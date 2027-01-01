"use client";
import type { Plan } from "@/generated/prisma/client";
import { planSchema } from "@/lib/validation";
import { updatePlan } from "@/server/actions/admin";
import { AreaField, CheckField, ServerForm, Submit, TextField, useServerForm } from "./form";
export function PlanForm({ plan: p, free }: { plan: Plan; free: boolean }) {
  const n = (v: number | null) => (v === null ? "" : v);
  const state = useServerForm({ schema: planSchema, defaults: { id: p.id, name: p.name, description: p.description, features: p.features.join("\n"), monthly: String(p.monthlyCents / 100), yearly: String(p.yearlyCents / 100), maxMembers: n(p.maxMembers), maxClients: n(p.maxClients), maxProjects: n(p.maxProjects), maxStorageMb: n(p.maxStorageMb), trialDays: p.trialDays, isPublic: p.isPublic }, action: (v) => updatePlan(v), success: `${p.name} saved` });
  return <ServerForm state={state}><div className="grid gap-4 sm:grid-cols-2"><TextField name="name" label="Name" /><TextField name="description" label="Description" /><TextField name="monthly" label={`Monthly (${p.currency})`} inputMode="decimal" disabled={free} /><TextField name="yearly" label={`Yearly (${p.currency})`} inputMode="decimal" disabled={free} /><TextField name="maxMembers" label="Team members" inputMode="numeric" placeholder="Unlimited" /><TextField name="maxClients" label="Active clients" inputMode="numeric" placeholder="Unlimited" /><TextField name="maxProjects" label="Active projects" inputMode="numeric" placeholder="Unlimited" /><TextField name="maxStorageMb" label="Storage (MB)" inputMode="numeric" placeholder="Unlimited" /><TextField name="trialDays" label="Trial days" type="number" min={0} max={90} /></div><AreaField name="features" label="Selling points" hint="One per line." /><CheckField name="isPublic" label="Show on the pricing page" /><Submit>Save plan</Submit></ServerForm>;
}
