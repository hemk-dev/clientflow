"use client";
import type { Plan } from "@/generated/prisma/client";
import { Button } from "@/components/ui/button";
import { changePlan } from "@/server/actions/workspace";
import { ConfirmButton, ActionButton } from "../forms/actions";
import { PlanPicker } from "./plan-picker";

export function BillingPlans({ org, plans, current, currentCents, interval, paid }: { org: string; plans: Plan[]; current: string; currentCents: number; interval: "MONTH" | "YEAR"; /** Has a live Stripe subscription. */ paid: boolean }) {
  return <PlanPicker plans={plans} start={interval} current={current} action={(p, i) => {
    if (p.key === current && (!p.monthlyCents || (paid && i === interval))) return <Button disabled variant="outline" className="w-full">Current plan</Button>;
    const change = changePlan.bind(null, org, { planKey: p.key, interval: i });
    if (!paid && p.monthlyCents) return <ActionButton className="w-full" action={change}>Subscribe</ActionButton>;
    const down = p.monthlyCents < currentCents, label = p.key === current ? `Switch to ${i === "YEAR" ? "yearly" : "monthly"}` : down ? "Downgrade" : "Upgrade";
    return <ConfirmButton safe className="w-full" variant={down ? "outline" : "default"} action={change} success="Plan updated" title={`${label} to ${p.name}?`} description={p.monthlyCents ? "The change is immediate. Stripe credits unused time and charges the difference on your next invoice." : paid ? "Your paid plan stays active until the end of the period, then you move to the free plan." : "The free plan's limits apply right away. Nothing is deleted."} confirm={label}>{label}</ConfirmButton>;
  }} />;
}
