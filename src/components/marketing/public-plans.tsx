"use client";
import Link from "next/link";
import { PlanPicker } from "@/components/app/plan-picker";
import { Button } from "@/components/ui/button";
import type { Plan } from "@/generated/prisma/client";
export function PublicPlans({ plans, highlight }: { plans: Plan[]; highlight?: string }) {
  return <PlanPicker plans={plans} highlight={highlight} action={(p) => <Button asChild className="w-full" variant={p.key === highlight ? "default" : "outline"}><Link href="/register">{p.trialDays ? `Try ${p.trialDays} days free` : p.monthlyCents ? "Create an account" : "Start free"}</Link></Button>} />;
}
