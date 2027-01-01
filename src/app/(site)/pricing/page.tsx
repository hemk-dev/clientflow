import type { Metadata } from "next";
import { connection } from "next/server";
import { PublicPlans } from "@/components/marketing/public-plans";
import { prisma } from "@/server/db";
import { ensurePlans } from "@/server/services/billing";
export const metadata: Metadata = { title: "Pricing", description: "Start free, add your team when you are ready. Every plan includes the client portal, projects, invoices and files.", alternates: { canonical: "/pricing" } };
const FAQ: [string, string][] = [
  ["Do my clients pay for the portal?", "No. Client logins are free on every plan and do not count as team members."],
  ["What happens when my trial ends?", "You move to the free plan. Nothing is deleted. If you are over its limits, you can still open and finish everything you have, but you cannot add more until you upgrade or archive something."],
  ["Can I change plan later?", "Yes, up or down at any time from the billing page. Stripe works out the difference for the days that are left."],
  ["How do I cancel?", "From the billing page, in two clicks. You keep the plan until the end of the period you have paid for."],
  ["Who receives my clients' payments?", "You do. You connect your own Stripe account, and card payments go straight to it."],
];
export default async function Pricing() {
  await connection();
  await ensurePlans();
  const plans = await prisma.plan.findMany({ where: { isPublic: true }, orderBy: { position: "asc" } }), trial = plans.find((p) => p.trialDays > 0);
  return <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 lg:py-20"><h1 className="text-5xl font-semibold tracking-[-0.035em] sm:text-6xl">Pricing</h1><p className="mt-4 mb-10 max-w-xl text-lg text-muted-foreground">{trial ? `Every new workspace starts with ${trial.trialDays} days of ${trial.name}. No card needed.` : "Start free. No card needed."}</p><PublicPlans plans={plans} highlight={trial?.key} /><section className="mt-20 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"><h2 className="text-3xl font-semibold">Common questions</h2><dl>{FAQ.map(([q, a]) => <div key={q} className="border-t py-5"><dt className="text-lg font-semibold">{q}</dt><dd className="mt-1.5 max-w-prose text-muted-foreground">{a}</dd></div>)}</dl></section></div>;
}
